# สวนลุงสน — โปรเจคระบบจัดการสวน

## โครงสร้างโฟลเดอร์

```
สวนลุงสน/
├── palm/                    ← ไฟล์ต้นฉบับสวนปาล์ม (เก็บไว้สำรอง)
│   ├── palm_api.gs          — Google Apps Script สวนปาล์ม
│   ├── palm_dashboard.html  — Dashboard สวนปาล์ม (standalone)
│   └── api_tester.html      — Form บันทึกข้อมูลสวนปาล์ม (standalone)
│
├── rubber/                  ← ไฟล์สวนยางพารา
│   └── rubber_api.gs        — Google Apps Script สวนยางพารา ⚠️ ต้องแก้ก่อน deploy
│
└── app/                     ← แอปรวม (ใช้งานจริง)
    ├── farm_tester.html     — Form บันทึกข้อมูล (ปาล์ม + ยาง รวมในไฟล์เดียว)
    └── farm_dashboard.html  — Dashboard (ปาล์ม + ยาง รวมในไฟล์เดียว)
```

## ก่อน Deploy — สิ่งที่ต้องแก้

### rubber/rubber_api.gs
| บรรทัด | Placeholder | แทนด้วย |
|--------|-------------|---------|
| 9 | `YOUR_RUBBER_SPREADSHEET_ID_HERE` | ID ของ Google Sheet ยางพารา |
| 206 | `YOUR_RUBBER_DRIVE_FOLDER_ID` | Folder ID ใน Google Drive สำหรับรูปยาง |

### app/farm_tester.html & app/farm_dashboard.html
- ค้นหา `RUBBER_TREES = 200` → เปลี่ยนเป็นจำนวนต้นยางจริง

## ขั้นตอน Deploy rubber_api.gs

1. สร้าง Google Sheet ใหม่ → เพิ่ม sheet ชื่อ **Rubber_Activity_Logs**
2. ใส่หัวคอลัมน์ A–S ตามที่ระบุในไฟล์ rubber_api.gs (บรรทัด 14–34)
3. Extensions > Apps Script → วางโค้ด rubber_api.gs
4. Deploy > New Deployment > Web App
   - Execute as: **Me**
   - Who has access: **Anyone**
5. คัดลอก URL → ใส่ในช่อง "Rubber API URL" ของ farm_tester.html และ farm_dashboard.html

## API ที่ใช้งานอยู่

| สวน | ไฟล์ Script | localStorage Key |
|-----|------------|-----------------|
| 🌴 ปาล์ม | palm_api.gs | `palmApiUrl` |
| 🌿 ยางพารา | rubber_api.gs | `rubberApiUrl` |
