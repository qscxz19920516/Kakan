// ★ 花間小憩・公會小遊戲排行榜、御神籤 & 花間夜櫻抽卡後端 (Google Apps Script)
// 支援：雙卡池獨立圖鑑（pool1/pool2）＋共用次數、每日四時段重置、額外獲得次數錢包、後端贈禮管理選單、兌換碼系統

const ALLOWED_GAME_SHEETS = ["MeowMilk", "HitMeow"];
const OMIKUJI_SHEET_NAME = "OmikujiLog";
const GACHA_PULLS_SHEET_NAME = "GachaPulls";
const GACHA_DEX_SHEET_NAME = "GachaDex";
const GACHA_BONUS_SHEET_NAME = "GachaBonus";
const GACHA_GIFT_LOG_SHEET_NAME = "GachaGiftLog";
const GACHA_CODES_SHEET_NAME = "GachaCodes";
const GACHA_CODE_CLAIMS_SHEET_NAME = "GachaCodeClaims";
const ANNOUNCEMENTS_SHEET_NAME = "Announcements";
const GACHA_RECYCLE_POINTS_SHEET_NAME = "GachaRecyclePoints";
const GACHA_RECYCLE_EXCHANGE_SHEET_NAME = "GachaRecycleExchangeLog";
const GACHA_RECYCLED_PULLS_SHEET_NAME = "GachaRecycledPulls";

const GACHA_RESET_HOURS = [0, 8, 12, 20]; // 每日四次重置：00:00、08:00、12:00、20:00（台北時間）
const ENABLE_DAILY_MILESTONE = true;     // ★ 每日抽滿 3 次贈 1 抽福利開關（false = 暫時取消；未來想重開改回 true 並重新部署即可）
const DEFAULT_ENABLE_POOL2 = true;       // ★ 第二彈卡池預設開關（false = 先隱藏不開放；之後直接點試算表選單即可一鍵即時切換，免重新部署）
const DEFAULT_ENABLE_POOL3 = true;        // ★ 第三彈卡池預設開關
const DEFAULT_ENABLE_POOL4 = true;        // ★ 第四彈卡池預設開關
const PROP_POOL2_ENABLED = "GACHA_POOL2_ENABLED";
const PROP_POOL3_ENABLED = "GACHA_POOL3_ENABLED";
const PROP_POOL4_ENABLED = "GACHA_POOL4_ENABLED";
const DAILY_MILESTONE_TARGET = 3;         // 當日正常時段抽滿 3 次贈送 1 次免費抽
const DAILY_MILESTONE_REWARD = 1;
const SOURCE_SLOT_FREE = "時段免費";
const SOURCE_EXTRA_DRAW = "額外獲得";
const LOG_SOURCE_DAILY_3 = "每日滿3抽";
const LOG_SOURCE_ADMIN_GIFT = "會長贈禮";
const LOG_SOURCE_REDEEM_CODE = "兌換碼";
const LOG_SOURCE_EXTRA_USED = "額外抽卡使用";
const LOG_SOURCE_RECYCLE_EXCHANGE = "回收滿10點兌換";
const RECYCLE_EXCHANGE_THRESHOLD = 10;

// ★ 試算表開啟時自動建立「🌸 花間抽卡管理」專屬後端選單
function onOpen() {
  try {
    SpreadsheetApp.getUi()
      .createMenu("🌸 花間抽卡管理")
      .addItem("🌸 開啟／關閉第二彈卡池", "adminTogglePool2Dialog")
      .addItem("🌿 開啟／關閉第三彈卡池", "adminTogglePool3Dialog")
      .addItem("🔮 開啟／關閉第四彈卡池", "adminTogglePool4Dialog")
      .addSeparator()
      .addItem("📢 新增公會公告", "adminCreateAnnouncementDialog")
      .addItem("🎁 贈送成員額外次數", "adminGiftBonusDialog")
      .addItem("🎫 新增兌換碼", "adminCreateCodeDialog")
      .addSeparator()
      .addItem("🔄 補算今日滿 3 抽獎勵", "backfillTodayDailyMilestones")
      .addItem("🛠️ 初始化所有抽卡分頁", "setupGachaBonusSheets")
      .addToUi();
  } catch (e) {}
}

// ★ 讀取第二彈卡池開關狀態（優先讀取試算表即時設定，未設定時使用 DEFAULT_ENABLE_POOL2）
function isPool2Enabled() {
  try {
    const raw = PropertiesService.getScriptProperties().getProperty(PROP_POOL2_ENABLED);
    if (raw === "true") return true;
    if (raw === "false") return false;
  } catch (e) {}
  return DEFAULT_ENABLE_POOL2;
}

function isPool3Enabled() {
  try {
    const raw = PropertiesService.getScriptProperties().getProperty(PROP_POOL3_ENABLED);
    if (raw === "true") return true;
    if (raw === "false") return false;
  } catch (e) {}
  return DEFAULT_ENABLE_POOL3;
}

function isPool4Enabled() {
  try {
    const raw = PropertiesService.getScriptProperties().getProperty(PROP_POOL4_ENABLED);
    if (raw === "true") return true;
    if (raw === "false") return false;
  } catch (e) {}
  return DEFAULT_ENABLE_POOL4;
}

function adminTogglePool3Dialog() {
  const ui = SpreadsheetApp.getUi();
  const cur = isPool3Enabled();
  const next = !cur;
  const promptTitle = next ? "🌿 開啟「第三彈・秘境森語」卡池" : "🔒 關閉「第三彈・秘境森語」卡池";
  const promptMsg = next
    ? "目前第三彈狀態：【已關閉（前端完全隱藏）】\n\n確定要「立即開啟」第三彈・秘境森語卡池嗎？"
    : "目前第三彈狀態：【已開啟（全公會可抽）】\n\n確定要「暫時關閉」第三彈・秘境森語卡池嗎？";
  const res = ui.alert(promptTitle, promptMsg, ui.ButtonSet.YES_NO);
  if (res !== ui.Button.YES) return;

  PropertiesService.getScriptProperties().setProperty(PROP_POOL3_ENABLED, next ? "true" : "false");
  ui.alert(
    next
      ? "✅ 「第三彈・秘境森語」已立即開啟！"
      : "✅ 「第三彈・秘境森語」已暫時關閉並於前端隱藏。"
  );
}

function adminTogglePool4Dialog() {
  const ui = SpreadsheetApp.getUi();
  const cur = isPool4Enabled();
  const next = !cur;
  const promptTitle = next ? "🔮 開啟「第四彈・花魂覺醒」卡池" : "🔒 關閉「第四彈・花魂覺醒」卡池";
  const promptMsg = next
    ? "目前第四彈狀態：【已關閉（前端完全隱藏）】\n\n確定要「立即開啟」第四彈・花魂覺醒卡池嗎？"
    : "目前第四彈狀態：【已開啟（全公會可抽）】\n\n確定要「暫時關閉」第四彈・花魂覺醒卡池嗎？";
  const res = ui.alert(promptTitle, promptMsg, ui.ButtonSet.YES_NO);
  if (res !== ui.Button.YES) return;

  PropertiesService.getScriptProperties().setProperty(PROP_POOL4_ENABLED, next ? "true" : "false");
  ui.alert(
    next
      ? "✅ 「第四彈・花魂覺醒」已立即開啟！"
      : "✅ 「第四彈・花魂覺醒」已暫時關閉並於前端隱藏。"
  );
}

// ★ 試算表管理選單：一鍵即時開啟／關閉第二彈卡池（免改程式碼、免重新部署）
function adminTogglePool2Dialog() {
  const ui = SpreadsheetApp.getUi();
  const cur = isPool2Enabled();
  const next = !cur;
  const promptTitle = next ? "🌸 開啟「第二彈・晨光花語」卡池" : "🔒 關閉「第二彈・晨光花語」卡池";
  const promptMsg = next
    ? "目前第二彈狀態：【已關閉（前端完全隱藏）】\n\n確定要「立即開啟」第二彈・晨光花語卡池嗎？\n（按「是」後免重新部署，成員重整或點同步就會立刻顯示第二彈）"
    : "目前第二彈狀態：【已開啟（全公會可抽）】\n\n確定要「暫時關閉」第二彈・晨光花語卡池嗎？\n（關閉後前端會隱藏第二彈頁籤，既有圖鑑與抽卡紀錄皆完整保留）";
  const res = ui.alert(promptTitle, promptMsg, ui.ButtonSet.YES_NO);
  if (res !== ui.Button.YES) return;

  PropertiesService.getScriptProperties().setProperty(PROP_POOL2_ENABLED, next ? "true" : "false");
  ui.alert(
    next
      ? "✅ 「第二彈・晨光花語」已立即開啟！\n\n成員重新整理網頁或點右上角「🔄 同步」就會出現第二彈卡池。"
      : "✅ 「第二彈・晨光花語」已暫時關閉並於前端隱藏。"
  );
}

function getOrCreateSheet(sheetName, headers, headerBg) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    const allSheets = ss.getSheets();
    for (let i = 0; i < allSheets.length; i++) {
      if (allSheets[i].getName().trim() === sheetName) {
        sheet = allSheets[i];
        break;
      }
    }
  }
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight("bold").setBackground(headerBg || "#ffeef2");
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function getOrCreateGameSheet(sheetName) {
  return getOrCreateSheet(sheetName, ["成員名稱", "最高分數", "詳細戰績", "更新時間"], "#ffeef2");
}

function getOrCreateOmikujiSheet() {
  return getOrCreateSheet(OMIKUJI_SHEET_NAME, ["抽籤日期", "籤別", "抽籤時間"], "#fff0f6");
}

function getOrCreateGachaPullsSheet() {
  const sheet = getOrCreateSheet(
    GACHA_PULLS_SHEET_NAME,
    ["抽卡日期", "公會暱稱", "卡片ID", "卡片名稱", "抽卡時間", "IP位址", "抽卡來源", "所屬卡池"],
    "#f3e8ff"
  );
  if (!String(sheet.getRange(1, 6).getValue() || "").trim()) {
    sheet.getRange(1, 6).setValue("IP位址").setFontWeight("bold").setBackground("#f3e8ff");
  }
  if (!String(sheet.getRange(1, 7).getValue() || "").trim()) {
    sheet.getRange(1, 7).setValue("抽卡來源").setFontWeight("bold").setBackground("#f3e8ff");
  }
  if (!String(sheet.getRange(1, 8).getValue() || "").trim()) {
    sheet.getRange(1, 8).setValue("所屬卡池").setFontWeight("bold").setBackground("#f3e8ff");
  }
  return sheet;
}

function getOrCreateGachaDexSheet() {
  const sheet = getOrCreateSheet(
    GACHA_DEX_SHEET_NAME,
    ["卡片ID", "卡片名稱", "抽取成員", "解鎖日期", "所屬卡池"],
    "#fef3c7"
  );
  if (!String(sheet.getRange(1, 5).getValue() || "").trim()) {
    sheet.getRange(1, 5).setValue("所屬卡池").setFontWeight("bold").setBackground("#fef3c7");
  }
  return sheet;
}

function getOrCreateGachaBonusSheet() {
  return getOrCreateSheet(
    GACHA_BONUS_SHEET_NAME,
    ["成員暱稱", "剩餘額外次數", "累計獲得", "最後更新時間"],
    "#dcfce7"
  );
}

function getOrCreateGachaGiftLogSheet() {
  return getOrCreateSheet(
    GACHA_GIFT_LOG_SHEET_NAME,
    ["日期", "時間", "成員暱稱", "變動次數", "來源", "備註"],
    "#e0f2fe"
  );
}

function getOrCreateGachaCodesSheet() {
  return getOrCreateSheet(
    GACHA_CODES_SHEET_NAME,
    ["兌換碼", "贈送次數", "類型(全公會/單次碼)", "總名額上限(0不限)", "到期日(YYYY-MM-DD)", "狀態(啟用/停用)", "備註"],
    "#fce7f3"
  );
}

function getOrCreateGachaCodeClaimsSheet() {
  return getOrCreateSheet(
    GACHA_CODE_CLAIMS_SHEET_NAME,
    ["領取日期", "領取時間", "兌換碼", "公會暱稱", "獲得次數", "IP位址"],
    "#fef9c3"
  );
}

function getOrCreateAnnouncementsSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(ANNOUNCEMENTS_SHEET_NAME);
  if (!sheet) {
    const allSheets = ss.getSheets();
    for (let i = 0; i < allSheets.length; i++) {
      if (allSheets[i].getName().trim() === ANNOUNCEMENTS_SHEET_NAME) {
        sheet = allSheets[i];
        break;
      }
    }
  }
  if (!sheet) {
    sheet = ss.insertSheet(ANNOUNCEMENTS_SHEET_NAME);
    const headers = ["狀態(啟用/停用)", "標籤", "公告標題", "公告內容", "發布日期", "到期日(YYYY-MM-DD)", "跳轉連結(選填)"];
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight("bold").setBackground("#ffe4e6");
    sheet.setFrozenRows(1);
    const todayStr = Utilities.formatDate(new Date(), "Asia/Taipei", "yyyy-MM-dd");
    sheet.appendRow(["停用", "🌸 活動", "（範例）第二彈・晨光花語正式開放！", "歡迎前往花間夜櫻抽卡頁面拉開大門抽取新卡！", todayStr, "", "gacha.html"]);
  }
  return sheet;
}

function getActiveAnnouncements() {
  const sheet = getOrCreateAnnouncementsSheet();
  const today = getGachaDateKey(new Date());
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];

  const colCount = Math.max(7, sheet.getLastColumn());
  const rows = sheet.getRange(2, 1, lastRow - 1, colCount).getValues();
  const pinned = [];
  const normal = [];

  for (let i = 0; i < rows.length; i++) {
    const status = String(rows[i][0] || "").trim().toUpperCase();
    const tag = String(rows[i][1] || "📢 公告").trim() || "📢 公告";
    const title = String(rows[i][2] || "").trim();
    const content = String(rows[i][3] || "").trim();
    const pubDate = formatSheetDateCell(rows[i][4]);
    const expireDate = formatSheetDateCell(rows[i][5]);
    const link = String(rows[i][6] || "").trim();

    if (!title && !content) continue;
    if (
      status === "停用" || status === "FALSE" || status === "0" ||
      status === "OFF" || status === "DISABLED" || status === "結束" || status === "已結束"
    ) {
      continue;
    }
    if (expireDate && today > expireDate) {
      continue;
    }

    const item = {
      id: "ann_" + (i + 2),
      tag: tag,
      title: title || "公會公告",
      content: content,
      date: pubDate,
      expireDate: expireDate,
      link: link
    };

    if (tag.indexOf("置頂") !== -1 || tag.indexOf("🔥") !== -1 || tag.indexOf("重要") !== -1) {
      pinned.unshift(item);
    } else {
      normal.unshift(item);
    }
  }

  return pinned.concat(normal);
}

// ★ 試算表後端管理選單：快速新增一則公會首頁公告
function adminCreateAnnouncementDialog() {
  const ui = SpreadsheetApp.getUi();
  const resTitle = ui.prompt("📢 新增公會首頁公告 (1/4)", "請輸入公告標題（例如：本週末公會戰集合提醒）：", ui.ButtonSet.OK_CANCEL);
  if (resTitle.getSelectedButton() !== ui.Button.OK) return;
  const title = String(resTitle.getResponseText() || "").trim();
  if (!title) {
    ui.alert("❌ 公告標題不可為空。");
    return;
  }

  const resContent = ui.prompt("📢 新增公會首頁公告 (2/4)", "請輸入公告詳細內容（可直接輸入或用 \n 換行）：", ui.ButtonSet.OK_CANCEL);
  if (resContent.getSelectedButton() !== ui.Button.OK) return;
  const content = String(resContent.getResponseText() || "").replace(/\\n/g, "\n").trim();

  const resTag = ui.prompt("📢 新增公會首頁公告 (3/4)", "請輸入標籤（例如：🔥 重要、🌸 活動、🎁 兌換碼；直接按確定預設為「📢 公告」）：", ui.ButtonSet.OK_CANCEL);
  if (resTag.getSelectedButton() !== ui.Button.OK) return;
  const tag = String(resTag.getResponseText() || "").trim() || "📢 公告";

  const resExpire = ui.prompt("📢 新增公會首頁公告 (4/4)", "到期日（格式 YYYY-MM-DD，例如 2026-12-20；留空表示需手動改為停用）：", ui.ButtonSet.OK_CANCEL);
  if (resExpire.getSelectedButton() !== ui.Button.OK) return;
  const expireStr = formatSheetDateCell(String(resExpire.getResponseText() || "").trim());

  const today = getGachaDateKey(new Date());
  const sheet = getOrCreateAnnouncementsSheet();
  sheet.appendRow(["啟用", tag, title, content, today, expireStr, ""]);
  SpreadsheetApp.flush();
  ui.alert(`✅ 公會公告已發布！\n\n標籤：${tag}\n標題：${title}\n到期日：${expireStr || "不限（手動改停用）"}\n\n成員開啟或重新整理首頁就會立刻看到囉！`);
}

// 一鍵初始化所有分頁（可在試算表選單或編輯器執行）
function getOrCreateGachaRecyclePointsSheet() {
  return getOrCreateSheet(
    GACHA_RECYCLE_POINTS_SHEET_NAME,
    ["成員暱稱", "目前回收點數", "累計回收張數", "最後更新時間"],
    "#ffe4e6"
  );
}

function getOrCreateGachaRecycleExchangeSheet() {
  return getOrCreateSheet(
    GACHA_RECYCLE_EXCHANGE_SHEET_NAME,
    ["兌換日期", "兌換時間", "公會暱稱", "消耗回收點數", "兌換後剩餘點數", "增加額外抽次數", "觸發卡片", "所屬卡池"],
    "#fae8ff"
  );
}

function getOrCreateGachaRecycledPullsSheet() {
  return getOrCreateSheet(
    GACHA_RECYCLED_PULLS_SHEET_NAME,
    ["抽卡識別碼", "回收日期", "回收時間", "公會暱稱", "所屬卡池", "卡片ID", "卡片名稱"],
    "#e0e7ff"
  );
}

function getRecyclePointsMap(sheet) {
  const map = {};
  const lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    const rows = sheet.getRange(2, 1, lastRow - 1, 2).getValues();
    for (let i = 0; i < rows.length; i++) {
      const m = String(rows[i][0] || "").trim();
      const pts = Math.max(0, Math.floor(Number(rows[i][1] || 0)) || 0);
      if (m) map[m] = pts;
    }
  }
  return map;
}

function isPullKeyAlreadyRecycled(usedSheet, pullKey) {
  if (!pullKey) return false;
  const lastRow = usedSheet.getLastRow();
  if (lastRow <= 1) return false;
  const rows = usedSheet.getRange(2, 1, lastRow - 1, 1).getValues();
  const target = String(pullKey).trim();
  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i][0] || "").trim() === target) return true;
  }
  return false;
}

function isCardUnlockedInDexSheet(dexSheet, poolId, cardId) {
  const lastRow = dexSheet.getLastRow();
  if (lastRow <= 1) return false;
  const colCount = Math.max(5, dexSheet.getLastColumn());
  const rows = dexSheet.getRange(2, 1, lastRow - 1, colCount).getValues();
  const targetPool = normalizePoolId(poolId);
  const targetCard = String(cardId || "").trim();
  for (let i = 0; i < rows.length; i++) {
    const rowCardId = String(rows[i][0] || "").trim();
    const rowPoolId = normalizePoolId(rows[i][4]);
    if (rowCardId === targetCard && rowPoolId === targetPool) {
      return true;
    }
  }
  return false;
}

function handleGachaRecycle(body) {
  const member = String((body && body.member) || "").trim().slice(0, 30);
  const poolId = normalizePoolId(body && body.poolId);
  const cardId = String((body && body.cardId) || "").trim().slice(0, 120);
  const cardName = String((body && body.cardName) || cardId || "").trim().slice(0, 120);
  const pullKey = String((body && body.pullKey) || "").trim().slice(0, 160);

  if (!member || !cardId) {
    return jsonResponse({ ok: false, error: "MISSING_PARAMS", message: "暱稱或卡片資訊不完整，無法回收。" });
  }

  const dexSheet = getOrCreateGachaDexSheet();
  if (!isCardUnlockedInDexSheet(dexSheet, poolId, cardId)) {
    return jsonResponse({ ok: false, error: "NOT_UNLOCKED", message: "此卡片尚未於全服圖鑑解鎖，無法回收。" });
  }

  const usedSheet = getOrCreateGachaRecycledPullsSheet();
  if (pullKey && isPullKeyAlreadyRecycled(usedSheet, pullKey)) {
    return jsonResponse({ ok: false, error: "ALREADY_RECYCLED", message: "這張卡片已經回收過囉！" });
  }

  const nowObj = new Date();
  const today = getGachaDateKey(nowObj);
  const nowTime = getGachaTimeStr(nowObj);
  const nowStamp = getGachaDateTimeStr(nowObj);

  const ptsSheet = getOrCreateGachaRecyclePointsSheet();
  const exSheet = getOrCreateGachaRecycleExchangeSheet();

  const lastRow = ptsSheet.getLastRow();
  let foundRow = -1;
  let curPts = 0;
  let curTotal = 0;
  if (lastRow > 1) {
    const rows = ptsSheet.getRange(2, 1, lastRow - 1, 3).getValues();
    for (let i = 0; i < rows.length; i++) {
      if (String(rows[i][0] || "").trim() === member) {
        foundRow = i + 2;
        curPts = Math.max(0, Math.floor(Number(rows[i][1] || 0)) || 0);
        curTotal = Math.max(0, Math.floor(Number(rows[i][2] || 0)) || 0);
        break;
      }
    }
  }

  let nextPts = curPts + 1;
  const nextTotal = curTotal + 1;
  let extraPullsAdded = 0;
  if (nextPts >= RECYCLE_EXCHANGE_THRESHOLD) {
    extraPullsAdded = Math.floor(nextPts / RECYCLE_EXCHANGE_THRESHOLD);
    nextPts = nextPts % RECYCLE_EXCHANGE_THRESHOLD;
  }

  const finalPullKey = pullKey || (member + "_" + poolId + "_" + cardId + "_" + nowObj.getTime());
  usedSheet.appendRow([finalPullKey, today, nowTime, member, poolId, cardId, cardName]);

  if (foundRow > 0) {
    ptsSheet.getRange(foundRow, 2, 1, 3).setValues([[nextPts, nextTotal, nowStamp]]);
  } else {
    ptsSheet.appendRow([member, nextPts, nextTotal, nowStamp]);
  }

  let remainingBonus = getMemberBonusCount(getOrCreateGachaBonusSheet(), member);
  if (extraPullsAdded > 0) {
    const usedPts = extraPullsAdded * RECYCLE_EXCHANGE_THRESHOLD;
    exSheet.appendRow([today, nowTime, member, usedPts, nextPts, extraPullsAdded, cardName, poolId]);
    remainingBonus = adjustMemberBonus(
      member,
      extraPullsAdded,
      LOG_SOURCE_RECYCLE_EXCHANGE,
      "回收滿" + usedPts + "點兌換（觸發卡：" + cardName + "）",
      nowObj
    );
  }

  SpreadsheetApp.flush();
  return jsonResponse({
    ok: true,
    member: member,
    poolId: poolId,
    cardId: cardId,
    recyclePoints: nextPts,
    totalRecycled: nextTotal,
    exchanged: extraPullsAdded > 0,
    extraPullsAdded: extraPullsAdded,
    remainingBonus: remainingBonus,
    message: extraPullsAdded > 0
      ? "🎉 回收成功！已集滿 10 點並自動兌換「額外獲得次數 +" + extraPullsAdded + "」（剩餘回收點數：" + nextPts + " / " + RECYCLE_EXCHANGE_THRESHOLD + "）"
      : "♻️ 回收成功！目前回收點數：" + nextPts + " / " + RECYCLE_EXCHANGE_THRESHOLD + " 點",
    state: getGachaState(true)
  });
}

function setupGachaBonusSheets() {
  getOrCreateGachaPullsSheet();
  getOrCreateGachaDexSheet();
  getOrCreateGachaBonusSheet();
  getOrCreateGachaGiftLogSheet();
  getOrCreateGachaCodesSheet();
  getOrCreateGachaCodeClaimsSheet();
  getOrCreateAnnouncementsSheet();
  getOrCreateGachaRecyclePointsSheet();
  getOrCreateGachaRecycleExchangeSheet();
  getOrCreateGachaRecycledPullsSheet();
  SpreadsheetApp.flush();
  try {
    SpreadsheetApp.getUi().alert("✅ 已完成所有分頁初始化（含 Announcements 公會公告分頁）！");
  } catch (e) {}
}

function getGachaDateKey(nowObj) {
  return Utilities.formatDate(nowObj || new Date(), "Asia/Taipei", "yyyy-MM-dd");
}

function getGachaTimeStr(nowObj) {
  return Utilities.formatDate(nowObj || new Date(), "Asia/Taipei", "HH:mm:ss");
}

function getGachaDateTimeStr(nowObj) {
  return Utilities.formatDate(nowObj || new Date(), "Asia/Taipei", "yyyy/MM/dd HH:mm:ss");
}

function getGachaSlotInfoFromDateAndHour(dateStr, hour) {
  const h = (typeof hour === "number" && !isNaN(hour)) ? Math.max(0, Math.min(23, Math.floor(hour))) : 0;
  let slotHour = GACHA_RESET_HOURS[0];
  let nextHour = null;
  for (let i = 0; i < GACHA_RESET_HOURS.length; i++) {
    if (h >= GACHA_RESET_HOURS[i]) {
      slotHour = GACHA_RESET_HOURS[i];
      nextHour = (i + 1 < GACHA_RESET_HOURS.length) ? GACHA_RESET_HOURS[i + 1] : null;
    }
  }
  const startStr = ("0" + slotHour).slice(-2);
  const endStr = nextHour !== null ? ("0" + nextHour).slice(-2) + ":00" : "24:00";
  const nextResetLabel = nextHour !== null ? ("今日 " + endStr) : "明天 00:00";
  return {
    date: dateStr,
    slotHour: slotHour,
    slotKey: dateStr + "_" + startStr,
    slotLabel: startStr + ":00–" + endStr,
    nextResetLabel: nextResetLabel
  };
}

function getCurrentGachaSlotInfo(nowObj) {
  const d = nowObj || new Date();
  const dateStr = getGachaDateKey(d);
  const hourNum = parseInt(Utilities.formatDate(d, "Asia/Taipei", "H"), 10) || 0;
  return getGachaSlotInfoFromDateAndHour(dateStr, hourNum);
}

function getGachaSlotKeyFromDateTime(dateStr, timeStr) {
  if (!dateStr) return "";
  const m = String(timeStr || "").trim().match(/^(\d{1,2}):/);
  const hourNum = m ? (parseInt(m[1], 10) % 24) : 0;
  return getGachaSlotInfoFromDateAndHour(dateStr, hourNum).slotKey;
}

function formatSheetDateCell(val) {
  if (val instanceof Date) {
    return Utilities.formatDate(val, "Asia/Taipei", "yyyy-MM-dd");
  }
  const raw = String(val || "").trim();
  const m = raw.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (m) {
    return m[1] + "-" + ("0" + m[2]).slice(-2) + "-" + ("0" + m[3]).slice(-2);
  }
  return raw;
}

function formatSheetTimeCell(val) {
  if (val instanceof Date) {
    return Utilities.formatDate(val, "Asia/Taipei", "HH:mm:ss");
  }
  return String(val || "").trim();
}

function parseNumericScore(val) {
  if (typeof val === "number") return val;
  const cleaned = String(val || "").replace(/[^\d.-]/g, "");
  return cleaned ? Number(cleaned) : NaN;
}

function normalizePoolId(rawPool) {
  const p = String(rawPool || "").trim().toLowerCase();
  if (p === "pool2" || p === "pool3" || p === "pool4") return p;
  return "pool1";
}

// ---------- 額外獲得次數錢包與稽核紀錄工具 ----------

function getBonusMap(bonusSheet) {
  const map = {};
  const lastRow = bonusSheet.getLastRow();
  if (lastRow > 1) {
    const rows = bonusSheet.getRange(2, 1, lastRow - 1, 2).getValues();
    for (let i = 0; i < rows.length; i++) {
      const m = String(rows[i][0] || "").trim();
      const cnt = Math.max(0, Math.floor(Number(rows[i][1] || 0)) || 0);
      if (m) {
        map[m] = cnt;
      }
    }
  }
  return map;
}

function getMemberBonusCount(bonusSheet, member) {
  const cleanMember = String(member || "").trim();
  if (!cleanMember) return 0;
  const lastRow = bonusSheet.getLastRow();
  if (lastRow > 1) {
    const rows = bonusSheet.getRange(2, 1, lastRow - 1, 2).getValues();
    for (let i = 0; i < rows.length; i++) {
      if (String(rows[i][0] || "").trim() === cleanMember) {
        return Math.max(0, Math.floor(Number(rows[i][1] || 0)) || 0);
      }
    }
  }
  return 0;
}

// 調整成員額外次數（delta > 0 為新增，delta < 0 為扣減），並自動寫入 GachaGiftLog 稽核明細
function adjustMemberBonus(member, delta, logSource, note, nowObj) {
  const cleanMember = String(member || "").trim();
  const numDelta = Math.trunc(Number(delta || 0));
  if (!cleanMember || !numDelta) return 0;

  const d = nowObj || new Date();
  const today = getGachaDateKey(d);
  const nowTime = getGachaTimeStr(d);
  const nowStamp = getGachaDateTimeStr(d);
  const bonusSheet = getOrCreateGachaBonusSheet();
  const giftLogSheet = getOrCreateGachaGiftLogSheet();

  const lastRow = bonusSheet.getLastRow();
  let foundRow = -1;
  let curRemain = 0;
  let curTotal = 0;
  if (lastRow > 1) {
    const rows = bonusSheet.getRange(2, 1, lastRow - 1, 3).getValues();
    for (let i = 0; i < rows.length; i++) {
      if (String(rows[i][0] || "").trim() === cleanMember) {
        foundRow = i + 2;
        curRemain = Math.max(0, Math.floor(Number(rows[i][1] || 0)) || 0);
        curTotal = Math.max(0, Math.floor(Number(rows[i][2] || 0)) || 0);
        break;
      }
    }
  }

  const nextRemain = Math.max(0, curRemain + numDelta);
  const nextTotal = numDelta > 0 ? (curTotal + numDelta) : curTotal;

  if (foundRow > 0) {
    bonusSheet.getRange(foundRow, 2, 1, 3).setValues([[nextRemain, nextTotal, nowStamp]]);
  } else {
    bonusSheet.appendRow([cleanMember, nextRemain, Math.max(0, numDelta), nowStamp]);
  }

  giftLogSheet.appendRow([
    today,
    nowTime,
    cleanMember,
    numDelta,
    String(logSource || "").trim(),
    String(note || "").trim()
  ]);

  return nextRemain;
}

function getDailyRewardedMemberSet(giftLogSheet, targetDate) {
  const rewarded = {};
  const lastRow = giftLogSheet.getLastRow();
  if (lastRow > 1) {
    const rows = giftLogSheet.getRange(2, 1, lastRow - 1, 5).getValues();
    for (let i = 0; i < rows.length; i++) {
      const rDate = formatSheetDateCell(rows[i][0]);
      const rMember = String(rows[i][2] || "").trim();
      const rSource = String(rows[i][4] || "").trim();
      if (rDate === targetDate && rMember && rSource === LOG_SOURCE_DAILY_3) {
        rewarded[rMember] = true;
      }
    }
  }
  return rewarded;
}

// 計算指定日期所有成員的「當日正常時段抽卡」不同時段數（空白來源一律視為既有正常時段抽卡）
function getNormalSlotCountsForDate(pullsSheet, targetDate) {
  const slotMapByMember = {};
  const lastRow = pullsSheet.getLastRow();
  if (lastRow > 1) {
    const colCount = Math.max(7, pullsSheet.getLastColumn());
    const rows = pullsSheet.getRange(2, 1, lastRow - 1, colCount).getValues();
    for (let i = 0; i < rows.length; i++) {
      const rDate = formatSheetDateCell(rows[i][0]);
      if (rDate !== targetDate) continue;
      const rMember = String(rows[i][1] || "").trim();
      if (!rMember) continue;
      const rTime = formatSheetTimeCell(rows[i][4]);
      const rSource = String(rows[i][6] || "").trim();
      if (rSource === SOURCE_EXTRA_DRAW) continue;
      const rSlotKey = getGachaSlotKeyFromDateTime(rDate, rTime);
      if (!slotMapByMember[rMember]) slotMapByMember[rMember] = {};
      slotMapByMember[rMember][rSlotKey] = true;
    }
  }
  const counts = {};
  Object.keys(slotMapByMember).forEach(m => {
    counts[m] = Object.keys(slotMapByMember[m]).length;
  });
  return counts;
}

// 內部補算工具（須在已持有 LockService 鎖定或單線程環境下呼叫）
function grantMissingDailyMilestonesLocked(targetDate, nowObj, noteText) {
  if (!ENABLE_DAILY_MILESTONE) return [];
  const pullsSheet = getOrCreateGachaPullsSheet();
  const giftLogSheet = getOrCreateGachaGiftLogSheet();
  const counts = getNormalSlotCountsForDate(pullsSheet, targetDate);
  const rewarded = getDailyRewardedMemberSet(giftLogSheet, targetDate);
  const grantedMembers = [];

  Object.keys(counts).forEach(member => {
    if (counts[member] >= DAILY_MILESTONE_TARGET && !rewarded[member]) {
      adjustMemberBonus(
        member,
        DAILY_MILESTONE_REWARD,
        LOG_SOURCE_DAILY_3,
        noteText || "當日抽滿3個時段贈送",
        nowObj
      );
      rewarded[member] = true;
      grantedMembers.push(member);
    }
  });

  if (grantedMembers.length > 0) {
    SpreadsheetApp.flush();
  }
  return grantedMembers;
}

// ★ 手動或自動補算「今天」已抽滿 3 次但尚未領獎的成員（會把今天既有抽卡紀錄一併計入）
function backfillTodayDailyMilestones() {
  if (!ENABLE_DAILY_MILESTONE) {
    try {
      SpreadsheetApp.getUi().alert("⏸️ 目前「每日抽滿 3 次贈 1 抽」福利已暫時取消（ENABLE_DAILY_MILESTONE = false），未執行補發。\n\n未來若要重新開啟，將腳本上方的 ENABLE_DAILY_MILESTONE 改回 true 即可。");
    } catch (e) {}
    return [];
  }
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const nowObj = new Date();
    const today = getGachaDateKey(nowObj);
    const granted = grantMissingDailyMilestonesLocked(today, nowObj, "當日抽滿3個時段贈送（含今日既有紀錄補算）");
    try {
      const ui = SpreadsheetApp.getUi();
      if (granted.length > 0) {
        ui.alert(`🎉 已完成今日（${today}）滿 3 抽補算！\n\n本次補發 +1 次的成員（共 ${granted.length} 位）：\n${granted.join("、")}`);
      } else {
        ui.alert(`✅ 今日（${today}）檢查完畢，沒有漏發的滿 3 抽獎勵喔！`);
      }
    } catch (e) {}
    return granted;
  } finally {
    lock.releaseLock();
  }
}

// ★ 試算表後端管理選單：會長贈送成員額外次數（前端完全不顯示入口）
function adminGiftBonusDialog() {
  const ui = SpreadsheetApp.getUi();
  const resMember = ui.prompt(
    "🎁 贈送成員額外抽卡次數",
    "請輸入要贈送的公會暱稱（多位請用逗號分隔，例如：百百,茶茶）：",
    ui.ButtonSet.OK_CANCEL
  );
  if (resMember.getSelectedButton() !== ui.Button.OK) return;
  const members = String(resMember.getResponseText() || "")
    .split(/[,，、\s]+/)
    .map(s => s.trim())
    .filter(Boolean);
  if (members.length === 0) {
    ui.alert("❌ 未輸入有效的公會暱稱。");
    return;
  }

  const resAmt = ui.prompt(
    "🎁 輸入贈送次數",
    `對象：${members.join("、")}\n請輸入要增加的次數（整數，例如 1 或 5；若要扣回修正可填負數如 -1）：`,
    ui.ButtonSet.OK_CANCEL
  );
  if (resAmt.getSelectedButton() !== ui.Button.OK) return;
  const delta = Math.trunc(Number(String(resAmt.getResponseText() || "").trim()));
  if (isNaN(delta) || delta === 0) {
    ui.alert("❌ 請輸入非 0 的整數次數。");
    return;
  }

  const resNote = ui.prompt(
    "🎁 備註（選填）",
    "可填寫發放原因（僅記錄在試算表 GachaGiftLog，前端不會顯示）：",
    ui.ButtonSet.OK_CANCEL
  );
  if (resNote.getSelectedButton() !== ui.Button.OK) return;
  const note = String(resNote.getResponseText() || "").trim() || "後端發放";

  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const nowObj = new Date();
    const summaryLines = [];
    members.forEach(m => {
      const remain = adjustMemberBonus(m, delta, LOG_SOURCE_ADMIN_GIFT, note, nowObj);
      summaryLines.push(`${m}：${delta > 0 ? "+" + delta : delta}（目前剩餘 ${remain} 次）`);
    });
    SpreadsheetApp.flush();
    ui.alert(`✅ 額外獲得次數發放完成！\n\n${summaryLines.join("\n")}`);
  } finally {
    lock.releaseLock();
  }
}

// ★ 試算表後端管理選單：快速新增一組兌換碼
function adminCreateCodeDialog() {
  const ui = SpreadsheetApp.getUi();
  const resCode = ui.prompt("🎫 新增兌換碼 (1/4)", "請輸入兌換碼（英數為主，自動轉大寫，例如 SAKURA2026）：", ui.ButtonSet.OK_CANCEL);
  if (resCode.getSelectedButton() !== ui.Button.OK) return;
  const code = String(resCode.getResponseText() || "").trim().toUpperCase();
  if (!code) {
    ui.alert("❌ 兌換碼不可為空。");
    return;
  }

  const resAmt = ui.prompt("🎫 新增兌換碼 (2/4)", `兌換碼：${code}\n請輸入可獲得的額外次數（例如 1 或 2）：`, ui.ButtonSet.OK_CANCEL);
  if (resAmt.getSelectedButton() !== ui.Button.OK) return;
  const amount = Math.floor(Number(String(resAmt.getResponseText() || "").trim()));
  if (isNaN(amount) || amount <= 0) {
    ui.alert("❌ 贈送次數必須為大於 0 的整數。");
    return;
  }

  const resType = ui.prompt("🎫 新增兌換碼 (3/4)", "請輸入類型：\n填「全公會」（每人限領 1 次）或「單次碼」（全站僅限 1 人領走）\n直接按確定預設為「全公會」：", ui.ButtonSet.OK_CANCEL);
  if (resType.getSelectedButton() !== ui.Button.OK) return;
  const rawType = String(resType.getResponseText() || "").trim();
  const codeType = rawType.indexOf("單次") !== -1 ? "單次碼" : "全公會";

  const resExpire = ui.prompt("🎫 新增兌換碼 (4/4)", "到期日（格式 YYYY-MM-DD，例如 2026-12-31；留空表示永久有效）：", ui.ButtonSet.OK_CANCEL);
  if (resExpire.getSelectedButton() !== ui.Button.OK) return;
  const expireStr = formatSheetDateCell(String(resExpire.getResponseText() || "").trim());

  const codesSheet = getOrCreateGachaCodesSheet();
  codesSheet.appendRow([code, amount, codeType, codeType === "單次碼" ? 1 : 0, expireStr, "啟用", "管理選單建立"]);
  SpreadsheetApp.flush();
  ui.alert(`✅ 兌換碼已建立！\n\n兌換碼：${code}\n贈送次數：+${amount} 次\n類型：${codeType}\n到期日：${expireStr || "不限"}`);
}

// ---------- 小遊戲與御神籤既有函式 ----------

function getTopList(sheet) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 1) return [];
  const rows = sheet.getRange(1, 1, lastRow, Math.max(4, sheet.getLastColumn())).getValues();
  const list = [];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const name = String(r[0] || "").trim();
    const numScore = parseNumericScore(r[1]);
    if (!name || name === "成員名稱" || isNaN(numScore)) continue;
    list.push({
      name: name,
      score: numScore,
      detail: String(r[2] || ""),
      updatedAt: String(r[3] || "")
    });
  }
  list.sort((a, b) => b.score - a.score);
  return list.slice(0, 10);
}

function getRecentOmikujiLogs(sheet, limit) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 1) return [];
  const rows = sheet.getRange(1, 1, lastRow, Math.max(3, sheet.getLastColumn())).getValues();
  const logs = [];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const d = formatSheetDateCell(r[0]);
    const slip = String(r[1] || "").trim();
    const t = formatSheetTimeCell(r[2]);
    if (!d || d === "抽籤日期" || !slip) continue;
    logs.push({ date: d, slip: slip, time: t });
  }
  return logs.slice(-(limit || 30)).reverse();
}

// ---------- 花間夜櫻抽卡核心狀態與操作 ----------

function getGachaState(skipAutoBackfill) {
  const nowObj = new Date();
  const slotInfo = getCurrentGachaSlotInfo(nowObj);
  const today = slotInfo.date;
  const pullsSheet = getOrCreateGachaPullsSheet();
  const dexSheet = getOrCreateGachaDexSheet();
  const bonusSheet = getOrCreateGachaBonusSheet();
  const giftLogSheet = getOrCreateGachaGiftLogSheet();

  const byMember = {};
  const logs = [];
  const normalSlotsByMember = {};
  const pLastRow = pullsSheet.getLastRow();
  if (pLastRow > 1) {
    const colCount = Math.max(8, pullsSheet.getLastColumn());
    const pRows = pullsSheet.getRange(2, 1, pLastRow - 1, colCount).getValues();
    for (let i = 0; i < pRows.length; i++) {
      const rDate = formatSheetDateCell(pRows[i][0]);
      const rMember = String(pRows[i][1] || "").trim();
      const rCardId = String(pRows[i][2] || "").trim();
      const rCardName = String(pRows[i][3] || "").trim();
      const rTime = formatSheetTimeCell(pRows[i][4]);
      const rSource = String(pRows[i][6] || "").trim() || SOURCE_SLOT_FREE;
      const rPoolId = normalizePoolId(pRows[i][7]);

      if (rDate === today && rMember) {
        const rSlotKey = getGachaSlotKeyFromDateTime(rDate, rTime);
        const isExtra = (rSource === SOURCE_EXTRA_DRAW);
        const entry = {
          cardId: rCardId,
          cardName: rCardName,
          time: rTime,
          slotKey: rSlotKey,
          source: rSource,
          poolId: rPoolId
        };

        // 僅將「目前時段正常免費抽」列入本時段已抽鎖定名單（兩池共用時段次數）
        if (!isExtra && rSlotKey === slotInfo.slotKey) {
          byMember[rMember] = entry;
        }
        // 統計當日正常時段不重複抽卡次數
        if (!isExtra) {
          if (!normalSlotsByMember[rMember]) normalSlotsByMember[rMember] = {};
          normalSlotsByMember[rMember][rSlotKey] = true;
        }

        // 今日抽卡牆保留當天兩池合併紀錄
        logs.unshift({
          date: rDate,
          member: rMember,
          cardId: rCardId,
          cardName: rCardName,
          time: rTime,
          slotKey: rSlotKey,
          source: rSource,
          poolId: rPoolId
        });
      }
    }
  }

  let rewardedToday = getDailyRewardedMemberSet(giftLogSheet, today);

  // 若發現今天已經有人抽滿 3 個時段但還沒補發獎勵，安全加鎖自動補發（確保不重複發放）
  if (ENABLE_DAILY_MILESTONE && !skipAutoBackfill) {
    let hasPendingBackfill = false;
    const memberKeys = Object.keys(normalSlotsByMember);
    for (let k = 0; k < memberKeys.length; k++) {
      const mName = memberKeys[k];
      if (Object.keys(normalSlotsByMember[mName]).length >= DAILY_MILESTONE_TARGET && !rewardedToday[mName]) {
        hasPendingBackfill = true;
        break;
      }
    }
    if (hasPendingBackfill) {
      const lock = LockService.getScriptLock();
      try {
        if (lock.tryLock(5000)) {
          grantMissingDailyMilestonesLocked(today, nowObj, "當日抽滿3個時段贈送（含今日既有紀錄自動補算）");
          rewardedToday = getDailyRewardedMemberSet(giftLogSheet, today);
        }
      } catch (e) {
      } finally {
        try { lock.releaseLock(); } catch (e) {}
      }
    }
  }

  const dailyProgress = {};
  Object.keys(normalSlotsByMember).forEach(m => {
    const cnt = Object.keys(normalSlotsByMember[m]).length;
    dailyProgress[m] = {
      count: cnt,
      target: DAILY_MILESTONE_TARGET,
      rewarded: Boolean(rewardedToday[m])
    };
  });
  Object.keys(rewardedToday).forEach(m => {
    if (!dailyProgress[m]) {
      dailyProgress[m] = {
        count: DAILY_MILESTONE_TARGET,
        target: DAILY_MILESTONE_TARGET,
        rewarded: true
      };
    }
  });

  const bonusByMember = getBonusMap(bonusSheet);
  const recycleByMember = getRecyclePointsMap(getOrCreateGachaRecyclePointsSheet());

  const dexByPool = { pool1: {}, pool2: {}, pool3: {}, pool4: {} };
  const dLastRow = dexSheet.getLastRow();
  if (dLastRow > 1) {
    const dColCount = Math.max(5, dexSheet.getLastColumn());
    const dRows = dexSheet.getRange(2, 1, dLastRow - 1, dColCount).getValues();
    for (let j = 0; j < dRows.length; j++) {
      const dCardId = String(dRows[j][0] || "").trim();
      const dCardName = String(dRows[j][1] || "").trim();
      const dPulledBy = String(dRows[j][2] || "").trim();
      const dPulledDate = formatSheetDateCell(dRows[j][3]);
      const dPoolId = normalizePoolId(dRows[j][4]);
      if (!dexByPool[dPoolId]) dexByPool[dPoolId] = {};
      if (dCardId && !dexByPool[dPoolId][dCardId]) {
        dexByPool[dPoolId][dCardId] = {
          cardName: dCardName,
          pulledBy: dPulledBy,
          pulledDate: dPulledDate
        };
      }
    }
  }

  return {
    ok: true,
    date: today,
    slotKey: slotInfo.slotKey,
    slotLabel: slotInfo.slotLabel,
    nextResetLabel: slotInfo.nextResetLabel,
    byMember: byMember,
    bonusByMember: bonusByMember,
    recycleByMember: recycleByMember,
    dailyMilestoneEnabled: ENABLE_DAILY_MILESTONE,
    pool2Enabled: isPool2Enabled(),
    pool3Enabled: isPool3Enabled(),
    pool4Enabled: isPool4Enabled(),
    dailyProgress: dailyProgress,
    logs: logs,
    dex: dexByPool.pool1,
    dexByPool: dexByPool
  };
}

function getPullKeyCacheKey(pullKey) {
  return "gacha_pullkey_" + String(pullKey || "").trim().slice(0, 160);
}

function readCachedPullResult(pullKey) {
  const cleanKey = String(pullKey || "").trim();
  if (!cleanKey) return null;
  try {
    const raw = CacheService.getScriptCache().get(getPullKeyCacheKey(cleanKey));
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}

function writeCachedPullResult(pullKey, payloadObj) {
  const cleanKey = String(pullKey || "").trim();
  if (!cleanKey) return;
  try {
    const jsonStr = JSON.stringify(payloadObj);
    if (jsonStr.length < 90000) {
      CacheService.getScriptCache().put(getPullKeyCacheKey(cleanKey), jsonStr, 600);
    }
  } catch (e) {}
}

function handleGachaSummon(body) {
  const member = String((body && body.member) || "").trim().slice(0, 30);
  const cardId = String((body && body.cardId) || "").trim().slice(0, 120);
  const cardName = String((body && body.cardName) || "").trim().slice(0, 120);
  const clientIp = String((body && body.ip) || "").trim().slice(0, 45);
  const forceExtra = Boolean(body && body.forceExtra);
  const poolId = normalizePoolId(body && body.poolId);
  const pullKey = String((body && body.pullKey) || "").trim().slice(0, 160);

  if (pullKey) {
    const cachedRes = readCachedPullResult(pullKey);
    if (cachedRes && cachedRes.ok) {
      return jsonResponse(Object.assign({}, cachedRes, {
        deduplicated: true,
        state: getGachaState(true)
      }));
    }
  }

  if (!member || !cardId) {
    return jsonResponse({ ok: false, error: "Missing gacha params" });
  }

  if (poolId === "pool2" && !isPool2Enabled()) {
    return jsonResponse({
      ok: false,
      poolDisabled: true,
      error: "POOL2_DISABLED",
      message: "第二彈卡池尚未開放喔，敬請期待！",
      state: getGachaState(true)
    });
  }

  if (poolId === "pool3" && !isPool3Enabled()) {
    return jsonResponse({
      ok: false,
      poolDisabled: true,
      error: "POOL3_DISABLED",
      message: "第三彈卡池尚未開放喔，敬請期待！",
      state: getGachaState(true)
    });
  }

  if (poolId === "pool4" && !isPool4Enabled()) {
    return jsonResponse({
      ok: false,
      poolDisabled: true,
      error: "POOL4_DISABLED",
      message: "第四彈卡池尚未開放喔，敬請期待！",
      state: getGachaState(true)
    });
  }

  const nowObj = new Date();
  const slotInfo = getCurrentGachaSlotInfo(nowObj);
  const today = slotInfo.date;
  const nowTime = getGachaTimeStr(nowObj);
  const pullsSheet = getOrCreateGachaPullsSheet();
  const dexSheet = getOrCreateGachaDexSheet();
  const bonusSheet = getOrCreateGachaBonusSheet();
  const giftLogSheet = getOrCreateGachaGiftLogSheet();

  // 先檢查今天該成員是否已抽滿 3 次既有紀錄卻還沒補發（在鎖內安全執行）
  if (ENABLE_DAILY_MILESTONE) {
    grantMissingDailyMilestonesLocked(today, nowObj, "當日抽滿3個時段贈送（含今日既有紀錄補算）");
  }

  // 檢查本時段是否已使用「時段免費」1 抽，並同時統計當日已抽過的正常時段數
  let existingSlotPull = null;
  const memberNormalSlotsToday = {};
  const pLastRow = pullsSheet.getLastRow();
  if (pLastRow > 1) {
    const colCount = Math.max(7, pullsSheet.getLastColumn());
    const existingRows = pullsSheet.getRange(2, 1, pLastRow - 1, colCount).getValues();
    for (let i = 0; i < existingRows.length; i++) {
      const rDate = formatSheetDateCell(existingRows[i][0]);
      const rMember = String(existingRows[i][1] || "").trim();
      if (rDate !== today || rMember !== member) continue;
      const rTime = formatSheetTimeCell(existingRows[i][4]);
      const rSource = String(existingRows[i][6] || "").trim() || SOURCE_SLOT_FREE;
      if (rSource === SOURCE_EXTRA_DRAW) continue;

      const rSlotKey = getGachaSlotKeyFromDateTime(rDate, rTime);
      memberNormalSlotsToday[rSlotKey] = true;
      if (rSlotKey === slotInfo.slotKey && !existingSlotPull) {
        existingSlotPull = {
          cardId: String(existingRows[i][2] || "").trim(),
          cardName: String(existingRows[i][3] || "").trim()
        };
      }
    }
  }

  let usedSource = SOURCE_SLOT_FREE;
  let dailyBonusGranted = false;

  if (existingSlotPull || forceExtra) {
    // 本時段免費額度已用完，或前端指定使用額外獲得次數（同裝置已由其他分身抽過免費卡）：改扣額外獲得次數
    const currentBonus = getMemberBonusCount(bonusSheet, member);
    if (currentBonus <= 0) {
      return jsonResponse({
        ok: false,
        alreadyPulled: true,
        error: existingSlotPull ? "ALREADY_PULLED_THIS_SLOT" : "NO_EXTRA_DRAWS",
        slotKey: slotInfo.slotKey,
        slotLabel: slotInfo.slotLabel,
        nextResetLabel: slotInfo.nextResetLabel,
        existing: existingSlotPull || { cardId: "", cardName: "額外獲得次數已用完" },
        state: getGachaState(true)
      });
    }
    // 扣減 1 次額外獲得次數並記錄使用明細
    usedSource = SOURCE_EXTRA_DRAW;
    adjustMemberBonus(member, -1, LOG_SOURCE_EXTRA_USED, "抽出：" + cardName, nowObj);
  }

  // 寫入抽卡紀錄（含 IP、抽卡來源與所屬卡池）
  pullsSheet.appendRow([today, member, cardId, cardName, nowTime, clientIp, usedSource, poolId]);

  // 若為本時段正常抽卡，檢查是否剛好達成「當日抽滿 3 次」
  if (ENABLE_DAILY_MILESTONE && usedSource === SOURCE_SLOT_FREE) {
    memberNormalSlotsToday[slotInfo.slotKey] = true;
    const normalCountToday = Object.keys(memberNormalSlotsToday).length;
    if (normalCountToday >= DAILY_MILESTONE_TARGET) {
      const rewardedToday = getDailyRewardedMemberSet(giftLogSheet, today);
      if (!rewardedToday[member]) {
        adjustMemberBonus(member, DAILY_MILESTONE_REWARD, LOG_SOURCE_DAILY_3, "當日抽滿3個時段贈送", nowObj);
        dailyBonusGranted = true;
      }
    }
  }

  // 更新對應卡池的全站共同圖鑑（各卡池圖鑑獨立計算；同卡池已解鎖則保留首位發現者暱稱不覆蓋）
  const dLastRow = dexSheet.getLastRow();
  let alreadyUnlocked = false;
  if (dLastRow > 1) {
    const dColCount = Math.max(5, dexSheet.getLastColumn());
    const dexRows = dexSheet.getRange(2, 1, dLastRow - 1, dColCount).getValues();
    for (let k = 0; k < dexRows.length; k++) {
      const rowCardId = String(dexRows[k][0] || "").trim();
      const rowPoolId = normalizePoolId(dexRows[k][4]);
      if (rowCardId === cardId && rowPoolId === poolId) {
        alreadyUnlocked = true;
        break;
      }
    }
  }

  if (!alreadyUnlocked) {
    dexSheet.appendRow([cardId, cardName, member, today, poolId]);
  }

  SpreadsheetApp.flush();
  const latestState = getGachaState(true);
  const finalPayload = {
    ok: true,
    alreadyPulled: false,
    poolId: poolId,
    usedSource: usedSource,
    dailyBonusGranted: dailyBonusGranted,
    state: latestState
  };
  if (pullKey) {
    writeCachedPullResult(pullKey, {
      ok: true,
      alreadyPulled: false,
      poolId: poolId,
      usedSource: usedSource,
      dailyBonusGranted: dailyBonusGranted
    });
  }
  return jsonResponse(finalPayload);
}

// ★ 兌換碼領取處理（一律直接匯入「額外獲得次數」）
function handleGachaRedeem(body) {
  const member = String((body && body.member) || "").trim().slice(0, 30);
  const rawCode = String((body && body.code) || "").trim().toUpperCase().slice(0, 40);
  const clientIp = String((body && body.ip) || "").trim().slice(0, 45);

  if (!member) {
    return jsonResponse({ ok: false, error: "NO_MEMBER", message: "請先點選你的公會暱稱再輸入兌換碼喔！" });
  }
  if (!rawCode) {
    return jsonResponse({ ok: false, error: "EMPTY_CODE", message: "請輸入兌換碼！" });
  }

  const nowObj = new Date();
  const today = getGachaDateKey(nowObj);
  const nowTime = getGachaTimeStr(nowObj);
  const codesSheet = getOrCreateGachaCodesSheet();
  const claimsSheet = getOrCreateGachaCodeClaimsSheet();

  const cLastRow = codesSheet.getLastRow();
  let matchedRowIdx = -1;
  let codeInfo = null;
  if (cLastRow > 1) {
    const cRows = codesSheet.getRange(2, 1, cLastRow - 1, 7).getValues();
    for (let i = 0; i < cRows.length; i++) {
      const sheetCode = String(cRows[i][0] || "").trim().toUpperCase();
      if (sheetCode === rawCode) {
        matchedRowIdx = i + 2;
        codeInfo = {
          code: sheetCode,
          amount: Math.floor(Number(cRows[i][1] || 0)) || 0,
          type: String(cRows[i][2] || "全公會").trim() || "全公會",
          maxClaims: Math.max(0, Math.floor(Number(cRows[i][3] || 0)) || 0),
          expireDate: formatSheetDateCell(cRows[i][4]),
          status: String(cRows[i][5] || "啟用").trim(),
          note: String(cRows[i][6] || "").trim()
        };
        break;
      }
    }
  }

  if (!codeInfo) {
    return jsonResponse({ ok: false, error: "CODE_NOT_FOUND", message: "查無此兌換碼，請確認大小寫或拼字是否正確。" });
  }

  const statusUpper = codeInfo.status.toUpperCase();
  if (statusUpper === "停用" || statusUpper === "已領完" || statusUpper === "FALSE" || statusUpper === "0" || statusUpper === "OFF" || statusUpper === "DISABLED") {
    return jsonResponse({ ok: false, error: "CODE_DISABLED", message: "這組兌換碼目前已停用或已領完囉。" });
  }

  if (codeInfo.amount <= 0) {
    return jsonResponse({ ok: false, error: "INVALID_CODE_AMOUNT", message: "這組兌換碼的獎勵設定異常，請聯絡管理員。" });
  }

  if (codeInfo.expireDate && today > codeInfo.expireDate) {
    return jsonResponse({ ok: false, error: "CODE_EXPIRED", message: `這組兌換碼已於 ${codeInfo.expireDate} 過期囉。` });
  }

  // 檢查兌換紀錄
  const isSingleUse = codeInfo.type.indexOf("單次") !== -1;
  const effectiveMaxClaims = isSingleUse ? 1 : codeInfo.maxClaims;
  let totalClaims = 0;
  let memberAlreadyClaimed = false;

  const clLastRow = claimsSheet.getLastRow();
  if (clLastRow > 1) {
    const clRows = claimsSheet.getRange(2, 1, clLastRow - 1, 4).getValues();
    for (let j = 0; j < clRows.length; j++) {
      const clCode = String(clRows[j][2] || "").trim().toUpperCase();
      const clMember = String(clRows[j][3] || "").trim();
      if (clCode === codeInfo.code) {
        totalClaims++;
        if (clMember === member) {
          memberAlreadyClaimed = true;
        }
      }
    }
  }

  if (memberAlreadyClaimed) {
    return jsonResponse({ ok: false, error: "ALREADY_CLAIMED", message: `【${member}】已經領取過這組兌換碼囉！` });
  }

  if (effectiveMaxClaims > 0 && totalClaims >= effectiveMaxClaims) {
    return jsonResponse({ ok: false, error: "CODE_LIMIT_REACHED", message: "這組兌換碼的名額已經全數領完囉！" });
  }

  // 寫入領取紀錄、加額外次數、寫稽核紀錄
  claimsSheet.appendRow([today, nowTime, codeInfo.code, member, codeInfo.amount, clientIp]);
  const newRemain = adjustMemberBonus(
    member,
    codeInfo.amount,
    LOG_SOURCE_REDEEM_CODE,
    "兌換碼：" + codeInfo.code + (codeInfo.note ? "（" + codeInfo.note + "）" : ""),
    nowObj
  );

  // 單次碼領完後自動標記狀態為「已領完」
  if (isSingleUse && matchedRowIdx > 0) {
    codesSheet.getRange(matchedRowIdx, 6).setValue("已領完");
  }

  SpreadsheetApp.flush();
  return jsonResponse({
    ok: true,
    code: codeInfo.code,
    granted: codeInfo.amount,
    remainingBonus: newRemain,
    message: `🎉 兌換成功！【${member}】額外獲得次數 +${codeInfo.amount}（目前共 ${newRemain} 次）`,
    state: getGachaState(true)
  });
}

// ---------- Web App HTTP 入口 ----------

function doGet(e) {
  try {
    const actionParam = String((e && e.parameter && e.parameter.action) || "").trim();
    if (actionParam === "announcements") {
      return jsonResponse({
        ok: true,
        date: getGachaDateKey(new Date()),
        announcements: getActiveAnnouncements()
      });
    }
    if (actionParam === "gacha_state") {
      return jsonResponse(getGachaState(false));
    }

    const typeParam = String((e && e.parameter && e.parameter.type) || "").trim();
    if (typeParam === "omikuji") {
      const sheet = getOrCreateOmikujiSheet();
      return jsonResponse({ ok: true, logs: getRecentOmikujiLogs(sheet, 30) });
    }

    const game = String((e && e.parameter && e.parameter.game) || "MeowMilk").trim();
    if (!ALLOWED_GAME_SHEETS.includes(game)) {
      return jsonResponse({ ok: false, error: "Invalid game" });
    }
    const sheet = getOrCreateGameSheet(game);
    return jsonResponse({ ok: true, game: game, top: getTopList(sheet) });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const body = JSON.parse(e.postData.contents);
    const actionName = String(body.action || "").trim();
    const actionType = String(body.type || "score").trim();

    if (actionName === "gacha_summon" || actionType === "gacha_summon") {
      return handleGachaSummon(body);
    }

    if (actionName === "gacha_redeem" || actionType === "gacha_redeem") {
      return handleGachaRedeem(body);
    }

    if (actionName === "gacha_recycle" || actionType === "gacha_recycle") {
      return handleGachaRecycle(body);
    }

    if (actionType === "omikuji") {
      const dateStr = String(body.date || "").trim() || Utilities.formatDate(new Date(), "Asia/Taipei", "yyyy-MM-dd");
      const slipKey = String(body.slip || "").trim().slice(0, 20);
      const timeStr = String(body.time || "").trim() || Utilities.formatDate(new Date(), "Asia/Taipei", "HH:mm:ss");
      if (!slipKey) {
        return jsonResponse({ ok: false, error: "Missing slip" });
      }
      const sheet = getOrCreateOmikujiSheet();
      sheet.appendRow([dateStr, slipKey, timeStr]);
      return jsonResponse({ ok: true, date: dateStr, slip: slipKey, time: timeStr });
    }

    const game = String(body.game || "").trim();
    const name = String(body.name || "").trim().slice(0, 20);
    const score = Math.floor(Number(body.score || 0));
    const detail = String(body.detail || "").slice(0, 80);

    if (!ALLOWED_GAME_SHEETS.includes(game) || !name || isNaN(score) || score < 0) {
      return jsonResponse({ ok: false, error: "Invalid payload" });
    }

    const sheet = getOrCreateGameSheet(game);
    const lastRow = sheet.getLastRow();
    const nowStr = Utilities.formatDate(new Date(), "Asia/Taipei", "yyyy/MM/dd HH:mm");
    let updated = false;
    let isNewBest = true;

    if (lastRow >= 1) {
      const rows = sheet.getRange(1, 1, lastRow, 2).getValues();
      for (let i = 0; i < rows.length; i++) {
        if (String(rows[i][0]).trim() === name) {
          const prevBest = parseNumericScore(rows[i][1]) || 0;
          if (score > prevBest) {
            sheet.getRange(i + 1, 2, 1, 3).setValues([[score, detail, nowStr]]);
          } else {
            isNewBest = false;
          }
          updated = true;
          break;
        }
      }
    }

    if (!updated) {
      sheet.appendRow([name, score, detail, nowStr]);
    }

    return jsonResponse({
      ok: true,
      isNewBest: isNewBest,
      top: getTopList(sheet)
    });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}