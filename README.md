# 番茄專注鐘

番茄鐘加白噪音的網頁 App（PWA）。不需要後端，資料只存在使用者的瀏覽器。Pro 版透過 Gumroad 一次買斷，序號由瀏覽器直接向 Gumroad 驗證。

- 免費版：25／5／15 分鐘番茄鐘、雨聲和白噪音（一次一種）、7 天統計、通知
- Pro：8 種聲音而且可以混音、自訂時間、12 週熱力圖、匯出 CSV、5 種主題色

全部零前期成本：GitHub Pages 免費託管，Gumroad 沒有月費（每筆抽成），Microsoft Store 個人帳號免費。

## 檔案

| 檔案 | 用途 |
|---|---|
| `config.js` | **上架前唯一要改的檔案**：Gumroad 商品 ID、購買連結、價格文字 |
| `index.html`、`style.css`、`app.js` | 畫面和邏輯 |
| `sounds.js` | 背景聲音（Web Audio 即時合成，沒有音檔、沒有版權問題） |
| `sw.js`、`manifest.webmanifest` | 離線使用、加到主畫面、上架商店需要 |
| `privacy.html` | 隱私政策（上架商店必填） |

## 本機測試

```bash
python3 -m http.server 5173
```

打開 http://localhost:5173 。在本機可以用序號 `DEV-PRO-TEST` 解鎖 Pro（只在 localhost 有效），在 console 執行 `__tomato.finish()` 可以直接讓計時結束。

## 上架流程

### 1. Gumroad：建立商品（約 10 分鐘）
1. 到 gumroad.com 註冊，New product → Digital product。
2. 名稱「番茄專注鐘 Pro」，價格例如 US$4.99（或 NT$150）。
3. Content 頁面勾選 **Generate a unique license key per sale**，畫面上會出現 `product_id`。
4. 把 `product_id` 和商品連結填進 `config.js`。
5. Settings → Payments 設定收款（台灣常見做法是 PayPal，再轉到銀行）。

### 2. GitHub Pages：免費上線
1. 把這個資料夾推到一個 public repo。
2. Settings → Pages → Source 選 `main`、資料夾選 `/ (root)`。
3. 幾分鐘後網址就是 `https://<帳號>.github.io/<repo>/`。

### 3. Microsoft Store：免費上架
1. 到 Microsoft Store 開發者頁面註冊個人帳號（免費，需要身分證件和自拍驗證）。
2. Partner Center → 新增 App → 保留名稱「番茄專注鐘」。
3. 到 pwabuilder.com 輸入 GitHub Pages 網址 → Package for stores → Windows，填入 Partner Center 給的身分資訊，下載套件。
4. 回到 Partner Center 上傳套件，填寫說明、截圖、分級和隱私政策網址（`.../privacy.html`）後送審。
5. 收款：Microsoft 的政策允許非遊戲 App 使用自己的付款方式（這裡是 Gumroad），送審前請再確認最新的 Store Policies。

### 4.（選擇性）Google Play
同樣用 PWABuilder 打包成 Android 版，需要一次付 US$25 的開發者註冊費。

## 改版
改完檔案後，把 `sw.js` 第一行的 `CACHE` 版本號加一（例如 `tomato-v2`），使用者下次開啟就會更新。
