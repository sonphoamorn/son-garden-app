// ============================================================
//  สวนปาล์มลุงสน — Google Apps Script API
//  วางโค้ดนี้ใน Extensions > Apps Script แล้ว Deploy > Web App
//  Execute as: Me | Who has access: Anyone
// ============================================================

const SPREADSHEET_ID = 'YOUR_SPREADSHEET_ID_HERE'; // ← ใส่ ID จาก URL ของ Google Sheet
const SHEET_LOGS     = 'Activity_Logs';
const SHEET_MASTER   = 'ระบบบริหารสวนปาล์มลุงสน Master ';
const SHEET_MAP      = 'Master_Palm_Map_Final';

// ── Utility ──────────────────────────────────────────────────
function getSheet(name) {
  return SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(name);
}

function jsonResponse(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

function generateLogId() {
  return Utilities.getUuid().replace(/-/g, '').substring(0, 8);
}

// ── doGet — อ่านข้อมูล ────────────────────────────────────────
function doGet(e) {
  try {
    const action = e.parameter.action || 'logs';

    if (action === 'logs') {
      return getLogs();
    } else if (action === 'master') {
      return getMasterPlan();
    } else if (action === 'map') {
      return getPalmMap();
    } else if (action === 'summary') {
      return getSummary();
    }

    return jsonResponse({ error: 'Unknown action' });
  } catch (err) {
    return jsonResponse({ error: err.message });
  }
}

function getLogs() {
  const sheet = getSheet(SHEET_LOGS);
  const data  = sheet.getDataRange().getValues();
  const headers = data[0];
  const rows = data.slice(1).map(row => {
    const obj = {};
    headers.forEach((h, i) => obj[h] = row[i] instanceof Date ? Utilities.formatDate(row[i], 'Asia/Bangkok', 'yyyy-MM-dd') : row[i]);
    return obj;
  });
  return jsonResponse({ status: 'ok', data: rows });
}

function getMasterPlan() {
  const sheet = getSheet(SHEET_MASTER);
  const data  = sheet.getDataRange().getValues();
  const headers = data[0];
  const rows = data.slice(1).map(row => {
    const obj = {};
    headers.forEach((h, i) => obj[h] = row[i]);
    return obj;
  });
  return jsonResponse({ status: 'ok', data: rows });
}

function getPalmMap() {
  const sheet = getSheet(SHEET_MAP);
  const data  = sheet.getDataRange().getValues();
  const headers = data[0];
  const rows = data.slice(1).map(row => {
    const obj = {};
    headers.forEach((h, i) => obj[h] = row[i]);
    return obj;
  });
  return jsonResponse({ status: 'ok', data: rows });
}

function getSummary() {
  const sheet = getSheet(SHEET_LOGS);
  const data  = sheet.getDataRange().getValues();
  const headers = data[0];
  const rows = data.slice(1);

  const idxRevenue = headers.indexOf('รายได้รวม (จริง)');
  const idxCost    = headers.indexOf('ต้นทุนที่จ่ายจริง');
  const idxProfit  = headers.indexOf('กำไรสุทธิรอบนี้');
  const idxWeight  = headers.indexOf('น้ำหนักที่ได้จริง (กก.)');
  const idxType    = headers.indexOf('ประเภทกิจกรรม');

  let totalRevenue = 0, totalCost = 0, totalProfit = 0, totalWeight = 0;
  const byType = {};

  rows.forEach(row => {
    const type   = row[idxType] || '';
    const isHarv = type === 'เก็บเกี่ยว';
    // รายได้นับเฉพาะเก็บเกี่ยว ป้องกันข้อมูลเก่าที่อาจบันทึกผิด
    const rev    = isHarv ? (parseFloat(row[idxRevenue]) || 0) : 0;
    const cost   = parseFloat(row[idxCost])   || 0;
    const profit = rev - cost;
    const weight = parseFloat(row[idxWeight]) || 0;

    totalRevenue += rev;
    totalCost    += cost;
    totalProfit  += profit;
    totalWeight  += weight;

    if (!byType[type]) byType[type] = { revenue: 0, cost: 0, profit: 0, weight: 0, count: 0 };
    byType[type].revenue += rev;
    byType[type].cost    += cost;
    byType[type].profit  += profit;
    byType[type].weight  += weight;
    byType[type].count   += 1;
  });

  return jsonResponse({
    status: 'ok',
    summary: {
      totalRevenue,
      totalCost,
      totalProfit,
      totalWeight,
      recordCount: rows.length,
      byType
    }
  });
}

// ── doPost — บันทึกข้อมูล ─────────────────────────────────────
function doPost(e) {
  try {
    const payload = JSON.parse(e.postData.contents);
    const action  = payload.action || 'addLog';

    if (action === 'addLog') {
      return addActivityLog(payload.data);
    } else if (action === 'updateLog') {
      return updateActivityLog(payload.logId, payload.data);
    } else if (action === 'uploadPhoto') {
      return handlePhotoUpload(payload);
    }

    return jsonResponse({ error: 'Unknown action' });
  } catch (err) {
    return jsonResponse({ error: err.message });
  }
}

function addActivityLog(data) {
  const sheet   = getSheet(SHEET_LOGS);
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];

  const logId    = generateLogId();
  const today    = Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd');
  const actType  = data['ประเภทกิจกรรม'] || '';

  // รายได้เกิดได้เฉพาะกิจกรรม "เก็บเกี่ยว" เท่านั้น
  // ใช้ค่าที่ api_tester คำนวณส่งมาโดยตรง ไม่คำนวณซ้ำ
  const revenue = actType === 'เก็บเกี่ยว'
    ? (parseFloat(data['รายได้รวม (จริง)']) || 0)
    : 0;
  const cost    = parseFloat(data['ต้นทุนที่จ่ายจริง']) || 0;
  const profit  = revenue - cost;

  const newRow = headers.map(h => {
    if (h === 'Log_ID')             return logId;
    if (h === 'วันที่ดำเนินการ')    return data['วันที่ดำเนินการ'] || today;
    if (h === 'รายได้รวม (จริง)')   return revenue;
    if (h === 'กำไรสุทธิรอบนี้')    return profit;
    // ต้นทุนที่จ่ายจริง — ป้องกันไม่ให้กิจกรรมเก็บเกี่ยวบันทึกต้นทุน 0 ผิดพลาด
    if (h === 'ต้นทุนที่จ่ายจริง')  return cost;
    // น้ำหนักและราคา — เฉพาะเก็บเกี่ยวเท่านั้น
    if (h === 'น้ำหนักที่ได้จริง (กก.)') return actType === 'เก็บเกี่ยว' ? (parseFloat(data[h]) || 0) : 0;
    if (h === 'ราคาขายต่อหน่วย')         return actType === 'เก็บเกี่ยว' ? (parseFloat(data[h]) || 0) : 0;
    return data[h] !== undefined ? data[h] : '';
  });

  sheet.appendRow(newRow);
  return jsonResponse({ status: 'ok', logId, revenue, cost, profit,
    actType, note: revenue===0 && actType!=='เก็บเกี่ยว' ? 'ไม่มีรายได้ (บันทึกต้นทุนเท่านั้น)' : '' });
}

function updateActivityLog(logId, data) {
  const sheet   = getSheet(SHEET_LOGS);
  const allData = sheet.getDataRange().getValues();
  const headers = allData[0];
  const idxId   = headers.indexOf('Log_ID');

  for (let i = 1; i < allData.length; i++) {
    if (allData[i][idxId] === logId) {
      Object.keys(data).forEach(key => {
        const col = headers.indexOf(key);
        if (col >= 0) sheet.getRange(i + 1, col + 1).setValue(data[key]);
      });
      return jsonResponse({ status: 'ok', updated: logId });
    }
  }
  return jsonResponse({ error: 'Log ID not found: ' + logId });
}

// ════════════════════════════════════════════════════════════
//  3A — อัปโหลดรูปภาพหน้างาน
// ════════════════════════════════════════════════════════════

const PHOTO_FOLDER_ID = 'YOUR_GOOGLE_DRIVE_FOLDER_ID'; // ← ใส่ ID ของ Folder ใน Drive

// รับรูปจาก api_tester แล้วบันทึกลง Drive + อัปเดต URL ใน Sheet
function uploadActivityPhoto(base64Data, logId, mimeType, fileName) {
  try {
    // 1. หา/สร้าง Folder รายเดือน เช่น PalmPhotos/2569-04
    const root    = DriveApp.getFolderById(PHOTO_FOLDER_ID);
    const today   = new Date();
    const monthKey = Utilities.formatDate(today, 'Asia/Bangkok', 'yyyy-MM');
    let subFolder;
    const existing = root.getFoldersByName(monthKey);
    subFolder = existing.hasNext() ? existing.next() : root.createFolder(monthKey);

    // 2. สร้างไฟล์รูปใน Drive
    const ext      = mimeType.includes('png') ? '.png' : '.jpg';
    const safeName = (fileName || logId) + '_' + Date.now() + ext;
    const bytes    = Utilities.base64Decode(base64Data);
    const blob     = Utilities.newBlob(bytes, mimeType || 'image/jpeg', safeName);
    const file     = subFolder.createFile(blob);
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    const fileUrl  = 'https://drive.google.com/file/d/' + file.getId() + '/view';

    // 3. อัปเดตคอลัมน์ หมายเหตุ/รูปภาพ ใน Activity_Logs
    const sheet   = getSheet(SHEET_LOGS);
    const allData = sheet.getDataRange().getValues();
    const headers = allData[0];
    const idxId   = headers.indexOf('Log_ID');
    const idxImg  = headers.indexOf('หมายเหตุ/รูปภาพ');

    if (idxImg >= 0) {
      for (let i = 1; i < allData.length; i++) {
        if (String(allData[i][idxId]) === String(logId)) {
          const existing = allData[i][idxImg] ? allData[i][idxImg] + ' | ' : '';
          sheet.getRange(i + 1, idxImg + 1).setValue(existing + fileUrl);
          break;
        }
      }
    }

    return jsonResponse({
      status:   'ok',
      logId:    logId,
      fileName: safeName,
      url:      fileUrl,
      folder:   monthKey
    });
  } catch (err) {
    return jsonResponse({ error: err.message });
  }
}

// รับ multipart POST จาก doPost
function handlePhotoUpload(payload) {
  return uploadActivityPhoto(
    payload.base64,
    payload.logId,
    payload.mimeType || 'image/jpeg',
    payload.fileName || null
  );
}
