// 上架前只需要改這個檔案。
window.APP_CONFIG = {
  appName: "番茄專注鐘",
  priceText: "NT$150 一次買斷",

  // 自己收款、自己發序號（tools/keygen.py）
  purchase: {
    methods: "LINE Pay、街口支付或銀行轉帳",
    // 買家私訊你的地方，例如 https://www.threads.net/@你的帳號 或 https://line.me/ti/p/~你的LINEID
    contactUrl: "",
    contactLabel: "私訊我購買",
  },
  // 由 python3 tools/keygen.py init 自動填入
  licensePublicKey: "BDL67NS8_F8Ed0z1B7IGU5tJDq3aTjkPrLJbBVCbUzVdvA6hW2y-ksyms4i3csNDPkFwrSpezWJj7UBWIJhzLes",
  // 退款或外流的序號編號，放進來就會失效，例如 [3, 17]
  revokedIds: [],

  // 選用：改用 Gumroad 販售時填這兩個（需要在 Gumroad 設定收款）
  gumroadProductId: "",
  buyUrl: "",
  // Gumroad 序號最多可以在幾台裝置啟用
  maxDevices: 5,
};
