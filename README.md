# 番茄專注鐘

番茄鐘加白噪音的網頁 App（PWA）。不需要後端，資料只存在使用者的瀏覽器。Pro 版由你自己收款（LINE Pay、街口、轉帳）、自己發序號；序號是數位簽章，網站離線就能驗證，別人無法偽造。

- 免費版：25／5／15 分鐘番茄鐘、雨聲和白噪音（一次一種）、7 天統計、通知
- Pro：8 種聲音而且可以混音、自訂時間、12 週熱力圖、匯出 CSV、5 種主題色

全部零成本、不用交身分資料給任何平台：GitHub Pages 免費託管，itch.io 免費上架。

## 檔案

| 檔案 | 用途 |
|---|---|
| `config.js` | **上架前唯一要改的檔案**：價格、付款方式、私訊連結、公鑰、停用名單 |
| `tools/keygen.py` | 產生和檢查 Pro 序號 |
| `index.html`、`style.css`、`app.js` | 畫面和邏輯 |
| `sounds.js` | 背景聲音（Web Audio 即時合成，沒有音檔、沒有版權問題） |
| `sw.js`、`manifest.webmanifest` | 離線使用、加到主畫面、上架商店需要 |
| `privacy.html` | 隱私政策（上架商店必填） |

## 本機測試

```bash
python3 -m http.server 5173
```

打開 http://localhost:5173 。在本機可以用序號 `DEV-PRO-TEST` 解鎖 Pro（只在 localhost 有效），在 console 執行 `__tomato.finish()` 可以直接讓計時結束。

## 賣出一份 Pro

```bash
python3 tools/keygen.py new "Threads @買家帳號"
```

把印出來的那段話傳給買家就完成了。每一筆都會記在 `../tomato-focus-keys/sales.csv`。

- **私鑰**在 `../tomato-focus-keys/private-key.pem`，在 repo 外面，不會被 commit。請另外備份；遺失就不能再發序號，外流則別人能自己產生序號。
- **退款或序號外流**：把該序號的編號加進 `config.js` 的 `revokedIds`，重新部署後就會失效。
- 想改用 Gumroad（需要在 Gumroad 設定收款）：填 `config.js` 的 `gumroadProductId` 和 `buyUrl`，購買按鈕就會改成 Gumroad。

## 上架

- **網站**：推到 GitHub 後，GitHub Pages 會自動更新（https://shiftline-tw.github.io/tomato-focus/）。
- **itch.io**：上架免費網頁 App 不需要身分驗證。打包：`git archive -o tomato-focus.zip HEAD`，上傳時 Kind of project 選 HTML。
- Microsoft Store、Google Play 都需要身分驗證，目前沒有使用。

## 改版
改完檔案後，把 `sw.js` 第一行的 `CACHE` 版本號加一（例如 `tomato-v2`），使用者下次開啟就會更新。
