# StanTech-TEST｜知識治理工作台

[互動工作台](index.html)　[驗收與 SQL 分析結果](evidence.html)　[資料模型與驗收條件](EVIDENCE.md)

鄭至翔 · 商業分析與知識治理作品集

一份規則更新後，搜尋仍可能找到舊文件。這個工作台把「規則長什麼樣、誰可以改、哪一版能使用、來源在哪」做成一段可操作的流程。

## 開啟使用

用瀏覽器開啟 `index.html`，也可以把檔案放在 GitHub Pages。工作台預載四筆合成紀錄，包含一條有新版草案的設備借用規則。無須安裝套件或登入。

1. 搜尋「設備借用」，預設只看到 7 天的現行版。將狀態切到「全部版本」，查看 10 天的草案與來源。
2. 以資料整理人開啟草案並送審。再切到審核人，輸入原因退回，或核准發布。
3. 核准發布後，「現行」搜尋會顯示 10 天；7 天版本在版本沿革仍可查閱。
4. 用「新增規則」建立自己的範例。重新整理確認資料仍在，也可以匯出 JSON 檢視資料和操作紀錄。

## 功能與設計

| 功能 | 對應需求 |
| --- | --- |
| 關鍵字、分類、狀態搜尋 | 預設使用現行規則，也能回查草案和歷史 |
| 草案、待審、退回、發布 | 將整理與審核職責分開，退回時留下原因 |
| 版本沿革與來源 | 新版發布時更新現行版，保留舊版與修訂關係 |
| 本機保存與 JSON 匯出 | 重新整理後可繼續操作，也可另存紀錄 |

設計參考 StanTech-ForMe 的治理概念。工作台以 HTML、CSS、JavaScript 和瀏覽器本機儲存實作。角色切換是本機示範，沒有伺服器驗證或多人協作。操作紀錄可用於展示流程，但瀏覽器本機資料可以被使用者修改。若瀏覽器停用本機儲存，可在本次頁面開啟期間操作。預載資料為合成範例，AI 協作實作。

## 程式架構與重現方式

| 路徑 | 資料如何流動 | 可檢查的輸出 |
| --- | --- | --- |
| [搜尋與審核](governance.js) | 將現行版和待處理版分開，篩選後依標題、內容與來源排序。送審、退回、發布都由同一套版本規則處理 | [互動工作台](index.html)可確認預設搜尋與版本沿革 |
| [重現流程](workflow-evidence.cjs) | 以固定時間和合成角色執行同一套工作台規則 | [流程驗收結果](workflow-evidence.json)及可重建的[匯出快照](sample_snapshot.json) |
| [稽核分析](audit_report.py) | 將快照載入 SQLite，用外鍵關聯紀錄與版本，再以 SQL 找出每次發布對應的最近一次送審 | [分析結果](audit-results.json)列出 4 筆版本、5 筆操作與 1 筆 60 秒的示範審核時間 |

使用 Node.js 18 和 Python 3.9 以上，兩者皆無第三方套件依賴。

```sh
node workflow-evidence.cjs
node --test tests/governance.test.cjs
python3 audit_report.py
python3 -m unittest -v test_audit_report
```

也可將工作台匯出的 JSON 交給同一份分析程式，例如 `python3 audit_report.py stantech-records.json`。SQLite 只在記憶體建立，分析輸出到終端機。合成情境的 60 秒是固定測試時間，供核對 SQL 的取法。

搜尋設計參考 StanTech-ForMe 的「先依狀態篩選，再對內容命中計分」。這個公開版本採工作台自己的合成紀錄和資料模型，公開的 SQL 報表讀取工作台匯出的快照。

## English summary

An AI-assisted knowledge-governance prototype inspired by StanTech-ForMe. Search prioritizes current rules and ranks matches by field. A reproducible workflow creates a synthetic audit snapshot, with a SQLite report linking published revisions to the corresponding submissions and summarizing activity by role.

## 放到 GitHub Pages

將本資料夾的檔案放在儲存庫根目錄。在 GitHub 的 **Settings → Pages** 選擇 **Deploy from a branch**，再選主分支和 **/(root)**。[GitHub 官方說明](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
