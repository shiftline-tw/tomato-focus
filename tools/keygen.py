#!/usr/bin/env python3
"""產生番茄專注鐘 Pro 序號（ECDSA P-256 數位簽章，網站離線就能驗證）。

私鑰和銷售紀錄放在 repo 外面的資料夾（預設 ../tomato-focus-keys），絕對不要 commit 或上傳。

    python3 tools/keygen.py init              # 第一次使用：建立私鑰，並把公鑰寫進 config.js
    python3 tools/keygen.py new "Threads @某某"  # 賣出一份：產生序號並記到 sales.csv
    python3 tools/keygen.py verify TOMATO-...  # 檢查一組序號
"""
import base64
import csv
import datetime as dt
import pathlib
import re
import struct
import sys

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.asymmetric.utils import decode_dss_signature, encode_dss_signature

ROOT = pathlib.Path(__file__).resolve().parent.parent
KEY_DIR = ROOT.parent / "tomato-focus-keys"
PRIVATE_KEY = KEY_DIR / "private-key.pem"
LEDGER = KEY_DIR / "sales.csv"
CONFIG = ROOT / "config.js"
PREFIX = "TOMATO-"
VERSION = 1
EPOCH = dt.date(2026, 1, 1)


def b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def unb64url(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def load_private():
    return serialization.load_pem_private_key(PRIVATE_KEY.read_bytes(), password=None)


def public_raw(private) -> str:
    point = private.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
    return b64url(point)


def init():
    if PRIVATE_KEY.exists():
        sys.exit(f"私鑰已經存在：{PRIVATE_KEY}\n重新建立會讓所有已賣出的序號失效，請先手動移走舊檔案。")
    KEY_DIR.mkdir(parents=True, exist_ok=True)
    private = ec.generate_private_key(ec.SECP256R1())
    PRIVATE_KEY.write_bytes(private.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()))
    PRIVATE_KEY.chmod(0o600)
    pub = public_raw(private)
    text = CONFIG.read_text()
    text, n = re.subn(r'licensePublicKey: "[^"]*"', f'licensePublicKey: "{pub}"', text)
    if n != 1:
        sys.exit(f"找不到 config.js 裡的 licensePublicKey，請手動填入：{pub}")
    CONFIG.write_text(text)
    print(f"已建立私鑰：{PRIVATE_KEY}（請備份到安全的地方，遺失就無法再發序號）")
    print("公鑰已寫進 config.js，記得 commit 並重新部署。")


def sign(license_id: int, day: int) -> str:
    payload = struct.pack(">BIH", VERSION, license_id, day)
    der = load_private().sign(payload, ec.ECDSA(hashes.SHA256()))
    r, s = decode_dss_signature(der)
    return PREFIX + b64url(payload + r.to_bytes(32, "big") + s.to_bytes(32, "big"))


def verify(key: str):
    raw = unb64url(key.strip().removeprefix(PREFIX))
    if len(raw) != 71:
        return None
    payload, sig = raw[:7], raw[7:]
    der = encode_dss_signature(int.from_bytes(sig[:32], "big"), int.from_bytes(sig[32:], "big"))
    try:
        load_private().public_key().verify(der, payload, ec.ECDSA(hashes.SHA256()))
    except InvalidSignature:
        return None
    _, license_id, day = struct.unpack(">BIH", payload)
    return license_id, EPOCH + dt.timedelta(days=day)


def new(note: str):
    rows = list(csv.reader(LEDGER.open(encoding="utf-8"))) if LEDGER.exists() else []
    license_id = len(rows) + 1
    today = dt.date.today()
    key = sign(license_id, (today - EPOCH).days)
    with LEDGER.open("a", newline="", encoding="utf-8") as f:
        csv.writer(f).writerow([license_id, today.isoformat(), note, key])
    print(f"#{license_id}  {note}\n")
    print("—— 複製下面這段傳給買家 ——\n")
    print("謝謝你購買番茄專注鐘 Pro！")
    print("打開 https://shiftline-tw.github.io/tomato-focus/ ，點右上角「升級 Pro」，貼上這組序號：\n")
    print(key)


def main():
    if len(sys.argv) < 2 or sys.argv[1] not in {"init", "new", "verify"}:
        sys.exit(__doc__)
    cmd = sys.argv[1]
    if cmd == "init":
        return init()
    if not PRIVATE_KEY.exists():
        sys.exit("還沒有私鑰，請先執行：python3 tools/keygen.py init")
    if cmd == "new":
        return new(" ".join(sys.argv[2:]) or "（無備註）")
    result = verify(sys.argv[2] if len(sys.argv) > 2 else "")
    print(f"有效：#{result[0]}，發行日 {result[1]}" if result else "無效的序號")


if __name__ == "__main__":
    main()
