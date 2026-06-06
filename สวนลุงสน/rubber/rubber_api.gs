// ============================================================
//  สวนยางพาราลุงสน — Google Apps Script API  (rubber_api.gs)
//  1. เปิด Google Sheet ยางพารา → Extensions > Apps Script
//  2. วางโค้ดนี้ แล้ว Deploy > New Deployment > Web App
//     Execute as: Me | Who has access: Anyone
//  3. คัดลอก URL มาใส่ใน farm_tester.html / farm_dashboard.html
// ============================================================

const R_SPREADSHEET_ID = '1WPMgbHE39AcgGcdciAoJmYxMMG8lFQSIfuf1ZihpLgg'; // Master V6 (รวมปาล์ม + ยาง)
const R_SHEET_LOGS     = 'Rubber_Activity_Logs';
const R_SHEET_MASTER   = 'ระบบบริหารสวนยางพารา Master';
const R_HARVEST_TYPE   = 'กรีดยาง';  // ← ประเภทเดียวที่นับรายได้

// ── คอลัมน์ที่ต้องมีใน Rubber_Activity_Logs (สร้างหัวคอลัมน์ใน Sheet) ──
//
//  A  Log_ID
//  B  วันที่ดำเนินการ
//  C  ประเภทกิจกรรม           (กรีดยาง / ใส่ปุ๋ย / ดูแลพื้นที่ / ฉีดพ่น / ปลูกยางซ่อม)
//  D  รหัสแผนงาน (Plan_Ref)
//  E  น้ำหนักที่ได้จริง (กก.)  (เฉพาะกรีดยาง)
//  F  ราคาขายต่อหน่วย          (เฉพาะกรีดยาง)
//  G  รายได้รวม (จริง)
//  H  ต้นทุนที่จ่ายจริง
//  I  กำไรสุทธิรอบนี้
//  J  ผู้บันทึก/คนงาน
//  K  หมายเหตุ/รูปภาพ
//  L  ปุ๋ย (กก./ต้น) รอบนี้    (เฉพาะใส่ปุ๋ย)
//  M  ปุ๋ยสะสมแล้ว (กก./ต้น)
//  N  ปุ๋ยคงเหลือ (กก./ต้น)
//  O  กระสอบปุ๋ยที่ใช้
//  P  ประเภทยา/สารเคมี         (เฉพาะฉีดพ่น)
//  Q  ปริมาณยา (มล./ต้น)       (เฉพาะฉีดพ่น)
//  R  จำนวนต้นที่ดำเนินการ     (ฉีดพ่น / ปลูกยางซ่อม)
//  S  ค่าแรง/ต้น (บาท)         (ปลูกยางซ่อม)

// ── Utility ──────────────────────────────────────────────────
function getSheet(name) {
  return SpreadsheetApp.openById(R_SPREADSHEET_ID).getSheetByName(name);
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
    if (action === 'logs')    return getLogs();
    if (action === 'master')  return getMasterPlan();
    if (action === 'summary') return getSummary();
    return jsonResponse({ error: 'Unknown action' });
  } catch (err) {
    return jsonResponse({ error: err.message });
  }
}

function getLogs() {
  const sheet   = getSheet(R_SHEET_LOGS);
  const data    = sheet.getDataRange().getValues();
  const headers = data[0];
  const rows    = data.slice(1).map(row => {
    const obj = {};
    headers.forEach((h, i) => {
      obj[h] = row[i] instanceof Date
        ? Utilities.formatDate(row[i], 'Asia/Bangkok', 'yyyy-MM-dd')
        : row[i];
    });
    return obj;
  });
  return jsonResponse({ status: 'ok', data: rows });
}

function getMasterPlan() {
  const sheet   = getSheet(R_SHEET_MASTER);
  const data    = sheet.getDataRange().getValues();
  const headers = data[0];
  const rows    = data.slice(1).map(row => {
    const obj = {};
    headers.forEach((h, i) => obj[h] = row[i]);
    return obj;
  });
  return jsonResponse({ status: 'ok', data: rows });
}

function getSummary() {
  const sheet   = getSheet(R_SHEET_LOGS);
  const data    = sheet.getDataRange().getValues();
  const headers = data[0];
  const rows    = data.slice(1);

  const idxRevenue = headers.indexOf('รายได้รวม (จริง)');
  const idxCost    = headers.indexOf('ต้นทุนที่จ่ายจริง');
  const idxWeight  = headers.indexOf('น้ำหนักที่ได้จริง (กก.)');
  const idxType    = headers.indexOf('ประเภทกิจกรรม');

  let totalRevenue = 0, totalCost = 0, totalWeight = 0;
  const byType = {};

  rows.forEach(row => {
    const type   = row[idxType] || '';
    const isHarv = type === R_HARVEST_TYPE;
    const rev    = isHarv ? (parseFloat(row[idxRevenue]) || 0) : 0;
    const cost   = parseFloat(row[idxCost])   || 0;
    const weight = parseFloat(row[idxWeight]) || 0;

    totalRevenue += rev;
    totalCost    += cost;
    totalWeight  += weight;

    if (!byType[type]) byType[type] = { revenue: 0, cost: 0, profit: 0, weight: 0, count: 0 };
    byType[type].revenue += rev;
    byType[type].cost    += cost;
    byType[type].profit  += (rev - cost);
    byType[type].weight  += weight;
    byType[type].count   += 1;
  });

  return jsonResponse({
    status: 'ok',
    summary: {
      totalRevenue,
      totalCost,
      totalProfit: totalRevenue - totalCost,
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
    if (action === 'addLog')      return addActivityLog(payload.data);
    if (action === 'updateLog')   return updateActivityLog(payload.logId, payload.data);
    if (action === 'uploadPhoto') return handlePhotoUpload(payload);
    return jsonResponse({ error: 'Unknown action' });
  } catch (err) {
    return jsonResponse({ error: err.message });
  }
}

function addActivityLog(data) {
  const sheet   = getSheet(R_SHEET_LOGS);
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];

  const logId   = generateLogId();
  const today   = Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd');
  const actType = data['ประเภทกิจกรรม'] || '';

  // รายได้นับเฉพาะ "กรีดยาง" เท่านั้น
  const revenue = actType === R_HARVEST_TYPE
    ? (parseFloat(data['รายได้รวม (จริง)']) || 0) : 0;
  const cost    = parseFloat(data['ต้นทุนที่จ่ายจริง']) || 0;
  const profit  = revenue - cost;

  const newRow = headers.map(h => {
    if (h === 'Log_ID')                    return logId;
    if (h === 'วันที่ดำเนินการ')           return data['วันที่ดำเนินการ'] || today;
    if (h === 'รายได้รวม (จริง)')          return revenue;
    if (h === 'กำไรสุทธิรอบนี้')           return profit;
    if (h === 'ต้นทุนที่จ่ายจริง')         return cost;
    if (h === 'น้ำหนักที่ได้จริง (กก.)')
      return actType === R_HARVEST_TYPE ? (parseFloat(data[h]) || 0) : 0;
    if (h === 'ราคาขายต่อหน่วย')
      return actType === R_HARVEST_TYPE ? (parseFloat(data[h]) || 0) : 0;
    return data[h] !== undefined ? data[h] : '';
  });

  sheet.appendRow(newRow);
  return jsonResponse({
    status: 'ok', logId, revenue, cost, profit, actType,
    note: revenue === 0 && actType !== R_HARVEST_TYPE
      ? 'ไม่มีรายได้ (บันทึกต้นทุนเท่านั้น)' : ''
  });
}

function updateActivityLog(logId, data) {
  const sheet   = getSheet(R_SHEET_LOGS);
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

// ── Photo Upload ──────────────────────────────────────────────
const R_PHOTO_FOLDER_ID = '1bZaGu0N6yFbNvfnPToQvFCyqoKRiM6DC'; // RubberPhotos folder

function uploadActivityPhoto(base64Data, logId, mimeType, fileName) {
  try {
    const root     = DriveApp.getFolderById(R_PHOTO_FOLDER_ID);
    const monthKey = Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM');
    const existing = root.getFoldersByName(monthKey);
    const subFolder = existing.hasNext() ? existing.next() : root.createFolder(monthKey);

    const ext      = mimeType.includes('png') ? '.png' : '.jpg';
    const safeName = (fileName || logId) + '_' + Date.now() + ext;
    const bytes    = Utilities.base64Decode(base64Data);
    const blob     = Utilities.newBlob(bytes, mimeType || 'image/jpeg', safeName);
    const file     = subFolder.createFile(blob);
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    const fileUrl  = 'https://drive.google.com/file/d/' + file.getId() + '/view';

    const sheet   = getSheet(R_SHEET_LOGS);
    const allData = sheet.getDataRange().getValues();
    const headers = allData[0];
    const idxId   = headers.indexOf('Log_ID');
    const idxImg  = headers.indexOf('หมายเหตุ/รูปภาพ');

    if (idxImg >= 0) {
      for (let i = 1; i < allData.length; i++) {
        if (String(allData[i][idxId]) === String(logId)) {
          const prev = allData[i][idxImg] ? allData[i][idxImg] + ' | ' : '';
          sheet.getRange(i + 1, idxImg + 1).setValue(prev + fileUrl);
          break;
        }
      }
    }

    return jsonResponse({ status: 'ok', logId, fileName: safeName, url: fileUrl, folder: monthKey });
  } catch (err) {
    return jsonResponse({ error: err.message });
  }
}

function handlePhotoUpload(payload) {
  return uploadActivityPhoto(
    payload.base64, payload.logId,
    payload.mimeType || 'image/jpeg',
    payload.fileName || null
  );
}