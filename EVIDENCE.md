# StanTech 的流程、資料模型與驗收證據

[查看驗收報告](evidence.html) · [規則程式](governance.js) · [驗收腳本](workflow-evidence.cjs) · [驗收輸出](workflow-evidence.json) · [測試](tests/governance.test.cjs)

## 從需求到可查核的結果

規則有來源、分類和內容。每個版本有獨立 ID、版本號和前一版 ID，並隸屬同一條規則。操作紀錄保留時間、角色、操作及退回原因。搜尋預設只取現行版本；審核過程中的內容仍可透過狀態篩選查閱。

| 驗收條件 | 如何重現 | 應看到的結果 |
| --- | --- | --- |
| 權限 | 整理人嘗試發布草案 | 操作被拒絕，現行版與草案狀態均未變更 |
| 送審與退回 | 整理人送審，審核人退回 | 預設搜尋仍是 v1，操作紀錄保留退回原因 |
| 發布與沿革 | 更新退回的草案，再送審並核准 | 預設搜尋改成 v2，v1 在歷史中標示已取代 |
| 序列化 | 匯出並重新讀取資料 | 版本關係和操作紀錄在往返後維持一致 |

```sh
node workflow-evidence.cjs
node --test tests/governance.test.cjs
```

腳本使用一組固定的示範日期，執行斷言後輸出狀態、版本歷史與稽核紀錄。角色是合成情境，仍可在工作台用自己的範例操作。越權嘗試由驗收腳本驗證，不加入成功操作的本機稽核紀錄。這份示範不含 StanTech-ForMe 的原始記憶或資料，前端由 AI 協作實作。

## 如何用 SQL 核對發布結果

[合成快照](sample_snapshot.json) · [Python 與 SQL](audit_report.py) · [查詢輸出](audit-results.json) · [測試](test_audit_report.py)

SQLite 以版本 ID 對照操作紀錄，並以版本欄位回查被取代的規則。合成案例共 4 筆版本和 5 筆操作，其中設備借用的現行版為 v2，來源是修訂單，前版是 v1。v2 曾被退回，所以計算審核時間時使用最後一次送審（03:03 UTC）到發布（03:04 UTC），結果為 60 秒。測試也檢查操作指到不存在的版本，以及同一規則出現兩個現行版本的情況。

```sh
node workflow-evidence.cjs --snapshot > demo-snapshot.json
python3 audit_report.py demo-snapshot.json
python3 -m unittest -v test_audit_report
```
