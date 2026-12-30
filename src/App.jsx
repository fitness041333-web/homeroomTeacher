import React, { useState, useEffect, useRef, useMemo } from 'react';
import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, signInAnonymously } from 'firebase/auth';
import { getFirestore, doc, setDoc, getDoc, getDocs, deleteDoc, collection, onSnapshot } from 'firebase/firestore';
import {
  Clock, Users, Grid, Briefcase, ClipboardList, Printer, Plus, Trash2, Edit3,
  X, AlertTriangle, Download, Save, Lock, Unlock, RefreshCw,
  Upload, ArrowUpDown, Sparkles, Shield, Calendar,
  RotateCcw, UserPlus, KeyRound, Database, Pin, BarChart3, Settings, CheckSquare,
  Bell, MessageSquare, Copy, ExternalLink, ChevronDown, ArrowDown, Send,
  Maximize2, Minimize2, FileText
} from 'lucide-react';

// ============================================================================
// Firebase 初始化設定 (直接鎖定連線至您的 recordthings-a8ea0 專案)
// ============================================================================
const firebaseConfig = {
  apiKey: "AIzaSyBS_AbwtMzzELoAgx66asphq0sGW0OoL6c",
  authDomain: "recordthings-a8ea0.firebaseapp.com",
  projectId: "recordthings-a8ea0",
  storageBucket: "recordthings-a8ea0.firebasestorage.app",
  messagingSenderId: "446954206198",
  appId: "1:446954206198:web:80bc5a1356f026fa738dd7"
};

let app = null;
let auth = null;
let db = null;
try {
  app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
  auth = getAuth(app);
  db = getFirestore(app);
} catch (e) {
  console.warn('Firebase init failed, using local fallback:', e);
}

const ENV_APP_ID = typeof __app_id !== 'undefined' && __app_id ? __app_id : 'homeroom-affairs-db';
const DEFAULT_ADMIN_PASSWORD = '8888';
const DEFAULT_SUPER_ADMIN_PASSWORD = 'admin8888';
const DEFAULT_COUNSELING_PASSWORD = '0000';
const LAST_CLASS_STORAGE_KEY = 'homeroom_last_selected_class';

// 午餐「小當家」Google 表單連結
const LUNCH_FORM_URL =
  'https://docs.google.com/forms/d/e/1FAIpQLSfhnW_ohssABRWNj2evvJbKHePik171BbdynXpHOMcynZQQaw/viewform';

// 學校「無聲廣播」Google 試算表設定（自動抓取並定時同步）
const BROADCAST_SHEET_ID = '1rIIdbs18K0iotQkfzU7v9XqxXfo2e4vl2W4HHNcvIrs';
const BROADCAST_SHEET_GID = '2053851815';
const BROADCAST_SHEET_VIEW_URL = `https://docs.google.com/spreadsheets/d/${BROADCAST_SHEET_ID}/edit?gid=${BROADCAST_SHEET_GID}#gid=${BROADCAST_SHEET_GID}`;
// 依分頁名稱或 gid 組合 Google 試算表讀取網址（使用 headers=0 避免 gviz 吃掉第一列狀態欄位）
const buildBroadcastSheetUrl = (type, { sheetName = '', gid = BROADCAST_SHEET_GID } = {}) => {
  if (type === 'export-csv') {
    return `https://docs.google.com/spreadsheets/d/${BROADCAST_SHEET_ID}/export?format=csv&gid=${gid}`;
  }
  const format = type === 'gviz-json' ? 'json' : 'csv';
  const base = `https://docs.google.com/spreadsheets/d/${BROADCAST_SHEET_ID}/gviz/tq?tqx=out:${format}&headers=0`;
  if (sheetName) return `${base}&sheet=${encodeURIComponent(sheetName)}`;
  return `${base}&gid=${gid}`;
};

const getInitialPreferredClass = () => {
  try {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const urlClass = params.get('class');
      if (urlClass && urlClass.trim()) return urlClass.trim();
      const saved = window.localStorage.getItem(LAST_CLASS_STORAGE_KEY);
      if (saved && saved.trim()) return saved.trim();
    }
  } catch (_) {}
  return '';
};

const getMetaRef = (source) => {
  if (source.mode === 'root') return doc(db, 'globalSettings', 'meta');
  return doc(db, 'artifacts', source.appId, 'public', 'data', 'globalSettings', 'meta');
};

const getClassCollectionRef = (source) => {
  if (source.mode === 'root') return collection(db, 'classData');
  return collection(db, 'artifacts', source.appId, 'public', 'data', 'classData');
};

const getClassDocRef = (source, className) => {
  if (source.mode === 'root') return doc(db, 'classData', className);
  return doc(db, 'artifacts', source.appId, 'public', 'data', 'classData', className);
};

// ============================================================================
// 預設資料與資料淨化工具函數
// ============================================================================
const DEFAULT_CLASSES = ['803班', '703班'];
const DEFAULT_LAYOUT = { gridRows: 6, gridCols: 6, blockedSeats: [] };
const WEEKDAY_LABELS = ['一', '二', '三', '四', '五'];

const DEFAULT_ROLES = [
  { id: 'c1', type: '幹部', name: '班長', assignees: [] },
  { id: 'c2', type: '幹部', name: '副班長', assignees: [] },
  { id: 'c3', type: '幹部', name: '風紀股長', assignees: [] },
  { id: 'c4', type: '幹部', name: '學藝股長', assignees: [] },
  { id: 'c5', type: '幹部', name: '總務股長', assignees: [] },
  { id: 'c6', type: '幹部', name: '衛生股長', assignees: [] },
  { id: 'c7', type: '幹部', name: '副衛生股長', assignees: [] },
  { id: 'c8', type: '幹部', name: '體育股長', assignees: [] },
  { id: 'c9', type: '幹部', name: '輔導股長', assignees: [] },
  { id: 'c10', type: '幹部', name: '資訊股長', assignees: [] },
  { id: 'r1', type: '小老師', name: '國文小老師', assignees: [] },
  { id: 'r2', type: '小老師', name: '英文小老師', assignees: [] },
  { id: 'r3', type: '小老師', name: '數學小老師', assignees: [] },
  { id: 'r4', type: '小老師', name: '自然小老師', assignees: [] },
  { id: 'r5', type: '小老師', name: '社會小老師', assignees: [] },
  { id: 'r6', type: '小老師', name: '健體小老師', assignees: [] },
  { id: 'r7', type: '小老師', name: '藝文小老師', assignees: [] },
  { id: 'r8', type: '小老師', name: '綜合小老師', assignees: [] },
  { id: 'r9', type: '小老師', name: '科技小老師', assignees: [] }
];

const DEFAULT_SWEEPS = [
  { id: 's1', type: '內掃', name: '黑板與講台', assignees: [] },
  { id: 's2', type: '內掃', name: '教室掃地', assignees: [] },
  { id: 's3', type: '內掃', name: '教室拖地', assignees: [] },
  { id: 's4', type: '內掃', name: '擦窗戶與窗台', assignees: [] },
  { id: 's5', type: '內掃', name: '整理講桌與櫃子', assignees: [] },
  { id: 's6', type: '外掃', name: '外掃區走廊', assignees: [] },
  { id: 's7', type: '外掃', name: '洗手台清潔', assignees: [] },
  { id: 's8', type: '外掃', name: '倒垃圾與廚餘', assignees: [] },
  { id: 's9', type: '外掃', name: '資源回收分類', assignees: [] }
];

const SAMPLE_STUDENTS = [
  { id: 'st1', number: 1, name: '林小晴', gender: '女', birthday: '2012/12/08', studentPhone: '0912-111-001', parentPhone: '0922-111-001', address: '臺北市松山區民生東路10號', note: '' },
  { id: 'st2', number: 2, name: '陳思妤', gender: '女', birthday: '2012/04/15', studentPhone: '0912-111-002', parentPhone: '0922-111-002', address: '臺北市松山區南京東路22號', note: '' },
  { id: 'st3', number: 3, name: '張雅婷', gender: '女', birthday: '2012/09/20', studentPhone: '0912-111-003', parentPhone: '0922-111-003', address: '臺北市松山區敦化北路55號', note: '對花生過敏' },
  { id: 'st4', number: 4, name: '王品涵', gender: '女', birthday: '2012/12/25', studentPhone: '0912-111-004', parentPhone: '0922-111-004', address: '臺北市松山區光復北路88號', note: '' },
  { id: 'st5', number: 5, name: '李宥希', gender: '女', birthday: '2012/07/11', studentPhone: '0912-111-005', parentPhone: '0922-111-005', address: '臺北市松山區八德路120號', note: '' },
  { id: 'st6', number: 6, name: '吳語彤', gender: '女', birthday: '2012/02/19', studentPhone: '0912-111-006', parentPhone: '0922-111-006', address: '臺北市松山區健康路33號', note: '' },
  { id: 'st21', number: 21, name: '黃宇辰', gender: '男', birthday: '2012/12/03', studentPhone: '0912-222-021', parentPhone: '0933-222-021', address: '臺北市松山區三民路45號', note: '籃球隊' },
  { id: 'st22', number: 22, name: '蔡承翰', gender: '男', birthday: '2012/05/14', studentPhone: '0912-222-022', parentPhone: '0933-222-022', address: '臺北市松山區富錦街66號', note: '' },
  { id: 'st23', number: 23, name: '劉柏宇', gender: '男', birthday: '2012/08/29', studentPhone: '0912-222-023', parentPhone: '0933-222-023', address: '臺北市松山區延壽街18號', note: '' },
  { id: 'st24', number: 24, name: '鄭子軒', gender: '男', birthday: '2012/11/02', studentPhone: '0912-222-024', parentPhone: '0933-222-024', address: '臺北市松山區新中街9號', note: '' },
  { id: 'st25', number: 25, name: '許哲維', gender: '男', birthday: '2012/01/17', studentPhone: '0912-222-025', parentPhone: '0933-222-025', address: '臺北市松山區塔悠路77號', note: '' },
  { id: 'st26', number: 26, name: '楊冠廷', gender: '男', birthday: '2012/06/30', studentPhone: '0912-222-026', parentPhone: '0933-222-026', address: '臺北市松山區撫遠街51號', note: '' }
];

const sanitizeStr = (val) => {
  if (val === null || val === undefined) return '';
  if (typeof val === 'object') return val.name !== undefined ? String(val.name) : JSON.stringify(val);
  return String(val);
};

const ensureArray = (val, fallback = []) => {
  if (Array.isArray(val)) return val;
  if (val && typeof val === 'object') return Object.values(val);
  return fallback;
};

const extractNum = (val) => {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'object') return val.number !== undefined ? Number(val.number) : null;
  const n = Number(val);
  return Number.isNaN(n) ? null : n;
};

const getTodayStr = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

const getWeekDates = (dateStr) => {
  const base = new Date(`${dateStr}T00:00:00`);
  const day = base.getDay();
  const diffToMon = day === 0 ? -6 : 1 - day;
  const mon = new Date(base);
  mon.setDate(base.getDate() + diffToMon);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(mon);
    d.setDate(mon.getDate() + i);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
};

const LEAVE_TYPES = [
  { id: '公假', label: '🏛️ 公假' },
  { id: '事假', label: '📝 事假' },
  { id: '病假', label: '🤒 病假' }
];

const PERIOD_NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8];

const getLeavePeriodText = (rec) => {
  if (!rec || rec.status !== 'leave') return '';
  if (rec.leaveAllDay === false && rec.leaveStartPeriod && rec.leaveEndPeriod) {
    const s = Math.min(Number(rec.leaveStartPeriod), Number(rec.leaveEndPeriod));
    const e = Math.max(Number(rec.leaveStartPeriod), Number(rec.leaveEndPeriod));
    return s === e ? `第${s}節` : `${s}-${e}節`;
  }
  return '整天';
};

const getLeaveLabel = (rec) => {
  const base = rec?.leaveType ? rec.leaveType : '請假';
  if (rec?.status === 'leave') {
    const periodText = getLeavePeriodText(rec);
    return periodText ? `${base}(${periodText})` : base;
  }
  return base;
};

// 學校每日出缺勤速報表 Google Form 設定
const REPORT_FORM_URL =
  'https://docs.google.com/forms/d/e/1FAIpQLSfrb4TISuryaiRgm7a7NthRVvRGzvwFIF41_YbRZYBOUS7GZw/formResponse';

const REPORT_FIELD_MAP = {
  sick:     ['entry.1592710873', 'entry.205121777',  'entry.781862585',  'entry.846869591'],
  personal: ['entry.1074637056', 'entry.1558051481', 'entry.1205964981', 'entry.1174329788'],
  official: ['entry.484670246',  'entry.1767728554', 'entry.1129396333', 'entry.2117888423'],
  absent:   ['entry.461745230',  'entry.1248117915', 'entry.327970436',  'entry.564915']
};

const downloadCSV = (filename, headers, rows) => {
  const escapeCell = (c) => `"${String(c ?? '').replace(/"/g, '""')}"`;
  const csv = '\uFEFF' + [headers, ...rows].map(r => r.map(escapeCell).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
};

// ============================================================================
// 無聲廣播與代調課解析工具
// ============================================================================
const BROADCAST_DEPARTMENTS = [
  {
    id: '教務處',
    label: '教務處',
    icon: '📚',
    bg: 'bg-[#EDF1F4]',
    border: 'border-[#99A8B5]',
    title: 'text-[#3F5364]',
    badge: 'bg-[#5C7488] text-white'
  },
  {
    id: '學務處',
    label: '學務處',
    icon: '🏃',
    bg: 'bg-[#EEF2EE]',
    border: 'border-[#A9B7AA]',
    title: 'text-[#445746]',
    badge: 'bg-[#6F8571] text-white'
  },
  {
    id: '總務處',
    label: '總務處',
    icon: '🔧',
    bg: 'bg-[#F4EFE8]',
    border: 'border-[#C7B9A9]',
    title: 'text-[#635343]',
    badge: 'bg-[#9A846E] text-white'
  },
  {
    id: '輔導室',
    label: '輔導室',
    icon: '💬',
    bg: 'bg-[#EFEFF2]',
    border: 'border-[#B6B6C2]',
    title: 'text-[#545460]',
    badge: 'bg-[#81818E] text-white'
  }
];

const normalizeFullWidth = (str) =>
  String(str || '')
    .replace(/[\uFF01-\uFF5E]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0))
    .replace(/\u3000/g, ' ');

const detectDepartmentByTag = (rawText) => {
  const s = normalizeFullWidth(rawText).trim();
  if (!s) return null;
  if (/^(?:教務處|教務主任|教學組|註冊組|設備組|資訊組|試務組|課研組|實驗研究組|圖書館)/.test(s)) return '教務處';
  if (/^(?:學務處|學務主任|訓育組|生教組|生活教育組|衛生組|體育組|活動組|社團組|學生活動組)/.test(s)) return '學務處';
  if (/^(?:總務處|總務主任|事務組|出納組|文書組|庶務組|保管組|營繕組|合作社|販賣機)/.test(s)) return '總務處';
  if (/^(?:輔導室|輔導處|輔導主任|輔導組|資料組|特教組|資源班)/.test(s)) return '輔導室';

  if (/教務處|教學組|註冊組|設備組|資訊組|試務組|課研組|圖書館/.test(s)) return '教務處';
  if (/學務處|訓育組|生教組|衛生組|體育組|活動組|社團組/.test(s)) return '學務處';
  if (/總務處|事務組|出納組|文書組|庶務組|合作社|販賣機/.test(s)) return '總務處';
  if (/輔導室|輔導處|輔導組|資料組|特教組|資源班/.test(s)) return '輔導室';
  return null;
};

const parseCSVRows = (csvText) => {
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;
  const text = String(csvText || '').replace(/^\uFEFF/, '');

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
};

const extractDateStrFromCell = (val) => {
  const s = normalizeFullWidth(val).trim();
  if (!s) return null;
  const gvizDate = s.match(/^Date\(\s*(\d{4})\s*,\s*(\d{1,2})\s*,\s*(\d{1,2})(?:\s*,.*)?\)$/i);
  if (gvizDate) {
    const y = Number(gvizDate[1]);
    const m = Number(gvizDate[2]) + 1;
    const d = Number(gvizDate[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }
  const west = s.match(/\b(20\d{2})[\/\-\.](\d{1,2})[\/\-\.](\d{1,2})\b/);
  if (west) {
    return `${west[1]}-${String(west[2]).padStart(2, '0')}-${String(west[3]).padStart(2, '0')}`;
  }
  const roc = s.match(/(?:^|[^\d])(1\d{2})[\/\-\.年](\d{1,2})[\/\-\.月](\d{1,2})(?:日)?(?:$|[^\d])/);
  if (roc) {
    const year = Number(roc[1]) + 1911;
    return `${year}-${String(roc[2]).padStart(2, '0')}-${String(roc[3]).padStart(2, '0')}`;
  }
  return null;
};

const isNoiseCellText = (rawText) => {
  const s = normalizeFullWidth(rawText).trim();
  if (!s) return true;
  if (s.includes('填速報表') || s.includes('填小當家') || s.includes('填完後重整此頁') || s.includes('開啟此頁面')) {
    return true;
  }
  if (s.includes('更新') && (/\d{1,2}:\d{2}/.test(s) || /(20\d{2}|1\d{2})[\/\-\.]\d{1,2}[\/\-\.]\d{1,2}/.test(s))) {
    return true;
  }
  if (/^(主食|主菜|副菜一|副菜二|青菜|湯品|意見回饋)\b/.test(s)) {
    return true;
  }
  if (/份量\s*\d/.test(s) && /口味\s*\d/.test(s)) {
    return true;
  }
  const exactNoise = new Set([
    '速報表', '病假', '事假', '公假', '缺曠', '小當家', '未填', '已填', '無',
    '無聲廣播', '節次', '更新', '意見回饋:', '意見回饋',
    '星期一', '星期二', '星期三', '星期四', '星期五', '星期六', '星期日'
  ]);
  if (exactNoise.has(s)) return true;
  if (/^\d{1,2}:\d{2}(\s*更新)?$/.test(s)) return true;
  if (/^\d{1,3}$/.test(s)) return true;
  if (/^(20\d{2}|1\d{2})[\/\-\.]\d{1,2}[\/\-\.]\d{1,2}$/.test(s)) return true;
  return false;
};

const isStatusOrLunchRow = (row) => {
  const cells = (row || []).map(c => normalizeFullWidth(c).trim());
  const firstTwo = cells.slice(0, 2);
  if (firstTwo.some(c => c === '速報表' || c === '小當家')) return true;
  const joined = cells.join(' ');
  if (joined.includes('主食') && joined.includes('主菜') && joined.includes('湯品')) return true;
  if (joined.includes('病假') && joined.includes('事假') && joined.includes('公假') && joined.includes('缺曠')) return true;
  return false;
};

const getClassCodeDigits = (classTitle) => {
  const m = normalizeFullWidth(classTitle).match(/\d{3}/);
  return m ? m[0] : '';
};

const escapeRegexStr = (str) => String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const parseGvizJsonToRows = (rawText) => {
  const str = String(rawText || '');
  const start = str.indexOf('{');
  const end = str.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('gviz JSON 格式無效');
  const json = JSON.parse(str.slice(start, end + 1));
  const table = json?.table;
  if (!table) throw new Error('gviz JSON 缺少 table');

  const rows = [];
  const colLabels = (table.cols || []).map(c => String(c?.label || '').trim());
  if (colLabels.some(Boolean)) rows.push(colLabels);

  (table.rows || []).forEach(r => {
    const cells = (r?.c || []).map(cell => {
      if (!cell) return '';
      if (cell.f !== undefined && cell.f !== null && String(cell.f).trim() !== '') return String(cell.f);
      if (cell.v !== undefined && cell.v !== null) return String(cell.v);
      return '';
    });
    rows.push(cells);
  });
  return rows;
};

// 解析試算表二維陣列中的「代調課課表」、「四處室無聲廣播」與「速報表／小當家」狀態（含跨列掃描與診斷紀錄）
const parseSchoolSheetRows = (rows, classTitle) => {
  const classCode = getClassCodeDigits(classTitle);
  const cleanClassTitle = normalizeFullWidth(classTitle).trim();
  const scheduleChanges = [];
  const scheduleDatesSeen = new Set();
  const consumedCells = new Set();

  let sheetUpdatedDate = '';
  let sheetUpdatedTime = '';
  let sheetQuickReportStatus = null;
  let sheetQuickReportTime = '';
  let sheetLunchStatus = null;
  let sheetLunchTime = '';
  const statusDebugRows = [];

  const extractHMFromText = (val) => {
    const s = normalizeFullWidth(val);
    const m = s.match(/(上午|下午|AM|PM)?\s*(?<!\d)([01]?\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?(?!\d)\s*(AM|PM)?/i);
    if (!m) return '';
    let h = Number(m[2]);
    const min = m[3];
    const meridiem = (m[1] || m[4] || '').toUpperCase();
    if ((meridiem === '下午' || meridiem === 'PM') && h < 12) h += 12;
    if ((meridiem === '上午' || meridiem === 'AM') && h === 12) h = 0;
    return `${String(h).padStart(2, '0')}:${min}`;
  };

  const DONE_RE = /已填|已完成|已送出|已回報|已評分|✓|✔|✅/;
  const PENDING_RE = /未填|尚未|未完成|未送出/;

  rows.forEach((row, rIdx) => {
    const cells = (row || []).map(c => normalizeFullWidth(c).trim());
    const joinedRow = cells.join(' ');
    if (/更新|速報表|小當家|已填|未填|尚未/.test(joinedRow) && statusDebugRows.length < 15) {
      statusDebugRows.push({
        label: /小當家/.test(joinedRow) ? '小當家' : /速報表/.test(joinedRow) ? '速報表' : '更新/狀態',
        rowIdx: rIdx + 1,
        cells: cells.slice(0, 12).map(c => c.slice(0, 24))
      });
    }

    if (!sheetUpdatedDate) {
      for (const c of cells) {
        if (c.includes('更新')) {
          let d = extractDateStrFromCell(c);
          if (!d) {
            const mdMatch = c.match(/(?:^|[^\d])(\d{1,2})[\/\-\.月](\d{1,2})(?:日)?(?:$|[^\d])/);
            if (mdMatch) {
              const mNum = Number(mdMatch[1]);
              const dNum = Number(mdMatch[2]);
              if (mNum >= 1 && mNum <= 12 && dNum >= 1 && dNum <= 31) {
                d = `${new Date().getFullYear()}-${String(mNum).padStart(2, '0')}-${String(dNum).padStart(2, '0')}`;
              }
            }
          }
          if (d) {
            sheetUpdatedDate = d;
            sheetUpdatedTime = extractHMFromText(c);
            break;
          }
        }
      }
    }

    // 收集本列與下方最多 2 列同區塊文字，解決「標題列與已填狀態／時間分開不同列」抓不到的問題
    const collectTaskScope = (startIdx, oppositeRe) => {
      const sameRowSlice = [];
      for (let c = startIdx; c < cells.length; c++) {
        if (c > startIdx && oppositeRe.test(cells[c])) break;
        if (cells[c]) sameRowSlice.push(cells[c]);
      }
      const nextRowsCells = [];
      for (let offset = 1; offset <= 2; offset++) {
        const nextRow = rows[rIdx + offset];
        if (!nextRow) break;
        const normNext = nextRow.map(c => normalizeFullWidth(c).trim());
        const nextJoined = normNext.join(' ');
        if (/節次/.test(nextJoined) || oppositeRe.test(normNext[0] || '') || oppositeRe.test(normNext[1] || '')) break;
        normNext.forEach(c => {
          if (c && !c.includes('更新')) nextRowsCells.push(c);
        });
      }
      return { sameRowSlice, scope: [...sameRowSlice, ...nextRowsCells] };
    };

    const qrIdx = cells.findIndex(c => /^(?:每日)?速報表(?:\s*[:：]|$)/.test(c) || (c.includes('速報表') && !c.includes('填速報表')));
    if (qrIdx !== -1) {
      const { sameRowSlice, scope } = collectTaskScope(qrIdx, /小當家/);
      const doneCell = scope.find(c => DONE_RE.test(c) && !PENDING_RE.test(c));
      const pendingCell = sameRowSlice.find(c => PENDING_RE.test(c)) || scope.find(c => PENDING_RE.test(c));
      if (doneCell) {
        sheetQuickReportStatus = 'done';
        sheetQuickReportTime = extractHMFromText(doneCell) || extractHMFromText(sameRowSlice.join(' ')) || extractHMFromText(scope.join(' ')) || sheetQuickReportTime;
      } else if (pendingCell && sheetQuickReportStatus !== 'done') {
        sheetQuickReportStatus = 'pending';
      }
    }

    const lunchIdx = cells.findIndex(c => /^小當家(?:\s*[:：]|$)/.test(c) || (c.includes('小當家') && !c.includes('填小當家')));
    if (lunchIdx !== -1) {
      const { sameRowSlice, scope } = collectTaskScope(lunchIdx, /速報表/);
      const cleanSameRow = sameRowSlice.filter(c => !c.includes('填小當家') && !c.includes('更新'));
      const doneCell = scope.find(c => DONE_RE.test(c) && !PENDING_RE.test(c));
      const pendingCell = cleanSameRow.find(c => PENDING_RE.test(c)) || scope.find(c => PENDING_RE.test(c));
      const sameRowTime = extractHMFromText(cleanSameRow.join(' '));
      if (doneCell) {
        sheetLunchStatus = 'done';
        sheetLunchTime = extractHMFromText(doneCell) || sameRowTime || extractHMFromText(scope.join(' ')) || sheetLunchTime;
      } else if (sameRowTime && !pendingCell && sheetLunchStatus !== 'done') {
        // 若同一列已出現填寫時間且無「未填」字樣，判定為已填
        sheetLunchStatus = 'done';
        sheetLunchTime = sameRowTime;
      } else if (pendingCell && sheetLunchStatus !== 'done') {
        sheetLunchStatus = 'pending';
      }
    }
  });

  // 備援：若未偵測到含「更新」字樣的日期，抓前 5 列第一個合法日期
  if (!sheetUpdatedDate) {
    for (let r = 0; r < Math.min(rows.length, 5) && !sheetUpdatedDate; r++) {
      for (const c of (rows[r] || [])) {
        const d = extractDateStrFromCell(c);
        if (d) {
          sheetUpdatedDate = d;
          break;
        }
      }
    }
  }

  // 1. 尋找「節次 1~8」表頭列
  let periodColMap = {};
  let headerRowIdx = -1;

  for (let r = 0; r < Math.min(rows.length, 30); r++) {
    const row = rows[r] || [];
    const tempMap = {};
    let periodLabelCol = -1;
    row.forEach((cell, c) => {
      const s = normalizeFullWidth(cell).trim();
      if (s === '節次' || s.includes('節次')) periodLabelCol = c;
      const pMatch = s.match(/^(?:第\s*)?([1-8])(?:\s*節)?$/);
      if (pMatch) tempMap[Number(pMatch[1])] = c;
    });
    if (Object.keys(tempMap).length >= 5 && (periodLabelCol >= 0 || Object.keys(tempMap).length >= 7)) {
      periodColMap = tempMap;
      headerRowIdx = r;
      if (periodLabelCol >= 0) consumedCells.add(`${r}:${periodLabelCol}`);
      if (periodLabelCol > 0) consumedCells.add(`${r}:${periodLabelCol - 1}`);
      consumedCells.add(`${r}:0`);
      Object.values(tempMap).forEach(colIdx => consumedCells.add(`${r}:${colIdx}`));
      break;
    }
  }

  // 2. 全表掃描「日期列 + 星期列」的代調課課表
  let currentClassInTable = '';
  const allDetectedClasses = new Set();
  const rawScheduleEntries = [];
  const scanStart = headerRowIdx >= 0 ? headerRowIdx + 1 : 0;

  for (let r = scanStart; r < rows.length; r++) {
    const row = rows[r] || [];
    const nextRow = rows[r + 1] || [];

    let dateCol = -1;
    let dateStr = null;
    let rawDateLabel = '';
    for (let c = 0; c < Math.min(6, row.length); c++) {
      const cellNorm = normalizeFullWidth(row[c]).trim();
      if (!cellNorm || cellNorm.includes('更新') || cellNorm.length > 28) continue;
      const d = extractDateStrFromCell(cellNorm);
      if (d) {
        dateCol = c;
        dateStr = d;
        rawDateLabel = cellNorm;
        break;
      }
    }

    const classScanLimit = dateCol > 0 ? dateCol : Math.min(3, row.length);
    for (let c = 0; c < classScanLimit; c++) {
      const s = normalizeFullWidth(row[c]).trim();
      if (!s || s.length > 15 || s.includes('更新') || s.includes(':')) continue;
      const clsMatch = s.match(/(?:^|[^\d])(\d{3})(?:\.0)?(?:班)?(?:$|[^\d])/);
      if (clsMatch) {
        currentClassInTable = clsMatch[1];
        allDetectedClasses.add(clsMatch[1]);
        consumedCells.add(`${r}:${c}`);
        break;
      }
    }

    if (!dateStr) continue;

    const weekdayCandidate = normalizeFullWidth(nextRow[dateCol] || '').trim();
    const hasWeekdayNextRow = /^(?:星期|週|禮拜)[一二三四五六日]$/.test(weekdayCandidate);

    if (headerRowIdx < 0 && !hasWeekdayNextRow) continue;

    consumedCells.add(`${r}:${dateCol}`);
    if (hasWeekdayNextRow) consumedCells.add(`${r + 1}:${dateCol}`);

    const effectivePeriodMap =
      Object.keys(periodColMap).length >= 5
        ? periodColMap
        : Object.fromEntries(Array.from({ length: 8 }, (_, idx) => [idx + 1, dateCol + 1 + idx]));

    const rowEntries = [];
    for (let p = 1; p <= 8; p++) {
      const colIdx = effectivePeriodMap[p];
      if (colIdx === undefined) continue;
      consumedCells.add(`${r}:${colIdx}`);
      if (hasWeekdayNextRow) consumedCells.add(`${r + 1}:${colIdx}`);

      const subjectText = String(row[colIdx] || '').trim();
      const teacherText = hasWeekdayNextRow ? String(nextRow[colIdx] || '').trim() : '';
      const isOfficeText = /^(?:教務處|學務處|總務處|輔導室)\s*[:：]/.test(normalizeFullWidth(subjectText));
      if (!isOfficeText && (subjectText || teacherText)) {
        rowEntries.push({
          id: `sch-${dateStr}-p${p}-${r}`,
          tableClass: currentClassInTable,
          date: dateStr,
          rawDate: rawDateLabel || dateStr,
          weekday: hasWeekdayNextRow ? weekdayCandidate : '',
          period: p,
          subject: subjectText || '異動',
          teacher: teacherText
        });
      }
    }

    rawScheduleEntries.push({
      tableClass: currentClassInTable,
      date: dateStr,
      entries: rowEntries
    });

    if (hasWeekdayNextRow) r++;
  }

  rawScheduleEntries.forEach(group => {
    const matchesTarget =
      !group.tableClass ||
      (Boolean(classCode) && group.tableClass === classCode);
    if (matchesTarget) {
      scheduleDatesSeen.add(group.date);
      group.entries.forEach(e => scheduleChanges.push(e));
    }
  });

  // 3. 解析無聲廣播內容
  const broadcasts = [];
  const seenSignatures = new Set();

  const pushBroadcast = (dept, group, content, rawIdx) => {
    const cleanContent = String(content || '')
      .replace(/^\s*[:：\-—]+\s*/, '')
      .trim();
    if (!cleanContent || isNoiseCellText(cleanContent)) return;
    if (/^[。、，,\.\s\-—:：]+$/.test(cleanContent)) return;

    const sig = `${dept}|${group}|${cleanContent}`;
    if (seenSignatures.has(sig)) return;
    seenSignatures.add(sig);

    const normContent = normalizeFullWidth(cleanContent);
    const isClassRelevant = classCode
      ? new RegExp(`(?<!\\d)${classCode}(?!\\d)`).test(normContent)
      : Boolean(cleanClassTitle.length >= 2 && normContent.includes(cleanClassTitle));

    broadcasts.push({
      id: `bc-${rawIdx}-${broadcasts.length}`,
      department: dept || '其他',
      group: group || '',
      content: cleanContent,
      isClassRelevant
    });
  };

  rows.forEach((row, rIdx) => {
    if (isStatusOrLunchRow(row)) return;
    (row || []).forEach((rawCell, cIdx) => {
      if (consumedCells.has(`${rIdx}:${cIdx}`)) return;
      const cellText = String(rawCell || '').trim();
      if (!cellText || isNoiseCellText(cellText)) return;

      const normCell = normalizeFullWidth(cellText);
      const deptHeaderMatch = normCell.match(/^(教務處|學務處|總務處|輔導室)\s*[:：]?\s*/);
      let parentDept = deptHeaderMatch ? deptHeaderMatch[1] : null;
      let bodyText = deptHeaderMatch ? cellText.slice(deptHeaderMatch[0].length).trim() : cellText;

      if (/【[^】]+】/.test(bodyText)) {
        const regex = /【([^】]+)】/g;
        const matches = [...bodyText.matchAll(regex)];

        if (matches.length > 0 && matches[0].index > 0) {
          const lead = bodyText.slice(0, matches[0].index).trim();
          if (lead && !isNoiseCellText(lead)) {
            const d = parentDept || detectDepartmentByTag(lead) || '其他';
            pushBroadcast(d, '', lead, `${rIdx}-${cIdx}-lead`);
          }
        }

        matches.forEach((m, mIdx) => {
          const groupName = m[1].trim();
          const start = m.index + m[0].length;
          const end = mIdx + 1 < matches.length ? matches[mIdx + 1].index : bodyText.length;
          const sectionContent = bodyText.slice(start, end).trim();
          if (!sectionContent) return;
          const resolvedDept = parentDept || detectDepartmentByTag(groupName) || detectDepartmentByTag(sectionContent) || '其他';
          pushBroadcast(resolvedDept, groupName, sectionContent, `${rIdx}-${cIdx}-${mIdx}`);
        });
      } else {
        const resolvedDept = parentDept || detectDepartmentByTag(bodyText) || '其他';
        pushBroadcast(resolvedDept, '', bodyText, `${rIdx}-${cIdx}`);
      }
    });
  });

  const debugRows = rows.slice(0, 12).map((row, idx) => ({
    rowIdx: idx + 1,
    cells: (row || []).slice(0, 12).map(c => String(c || '').trim().slice(0, 24))
  }));

  return {
    broadcasts,
    scheduleChanges,
    scheduleDates: Array.from(scheduleDatesSeen).sort(),
    sheetStatus: {
      updatedDate: sheetUpdatedDate,
      updatedTime: sheetUpdatedTime,
      quickReport: sheetQuickReportStatus,
      quickReportTime: sheetQuickReportTime,
      lunch: sheetLunchStatus,
      lunchTime: sheetLunchTime
    },
    debugInfo: {
      targetClassCode: classCode || '(無3碼)',
      detectedClasses: Array.from(allDetectedClasses),
      headerRow: headerRowIdx >= 0 ? headerRowIdx + 1 : '未偵測',
      periodColsCount: Object.keys(periodColMap).length,
      statusDebugRows,
      debugRows
    }
  };
};

const parseSchoolSheetData = (csvText, classTitle) => {
  return parseSchoolSheetRows(parseCSVRows(csvText), classTitle);
};

const matchStudentsInBroadcast = (text, classTitle, students) => {
  const matchedMap = new Map();
  const addMatch = (seatNum, reason) => {
    if (seatNum < 1 || seatNum > 50) return;
    if (!matchedMap.has(seatNum)) matchedMap.set(seatNum, new Set());
    matchedMap.get(seatNum).add(reason);
  };

  const norm = normalizeFullWidth(text);
  const classCode = getClassCodeDigits(classTitle);
  const cleanClassTitle = normalizeFullWidth(classTitle).trim();

  students.forEach(s => {
    const cleanName = String(s.name || '').trim();
    if (cleanName.length >= 2 && text.includes(cleanName)) {
      addMatch(Number(s.number), `姓名：${cleanName}`);
    }
  });

  if (classCode) {
    const fiveDigitRegex = new RegExp(`(?<!\\d)${classCode}(\\d{2})(?!\\d)`, 'g');
    let m;
    while ((m = fiveDigitRegex.exec(norm)) !== null) {
      addMatch(Number(m[1]), `座號代碼：${m[0]}`);
    }

    const sepRegex = new RegExp(`(?<!\\d)${classCode}[-_](\\d{1,2})(?!\\d)`, 'g');
    while ((m = sepRegex.exec(norm)) !== null) {
      addMatch(Number(m[1]), `座號代碼：${m[0]}`);
    }

    const listRegex = new RegExp(`(?<!\\d)${classCode}\\s*班?\\s*([0-9]{1,2}(?:\\s*[、,，\\s]\\s*[0-9]{1,2})*)\\s*號`, 'g');
    while ((m = listRegex.exec(norm)) !== null) {
      const nums = m[1].match(/\d{1,2}/g) || [];
      nums.forEach(n => addMatch(Number(n), `班級點名：${m[0]}`));
    }
  } else if (cleanClassTitle.length >= 2) {
    const escapedTitle = escapeRegexStr(cleanClassTitle);
    const namedListRegex = new RegExp(`${escapedTitle}\\s*([0-9]{1,2}(?:\\s*[、,，\\s]\\s*[0-9]{1,2})*)\\s*號`, 'g');
    let m;
    while ((m = namedListRegex.exec(norm)) !== null) {
      const nums = m[1].match(/\d{1,2}/g) || [];
      nums.forEach(n => addMatch(Number(n), `班級點名：${m[0]}`));
    }
  }

  return Array.from(matchedMap.entries()).map(([num, reasonsSet]) => ({
    num,
    reasons: Array.from(reasonsSet)
  }));
};

// 深度合併並解析各種舊版輔導紀錄格式
const COUNSEL_FIELD_KEYS = [
  'counselingRecords', 'counseling', 'counselingLogs', 'guidanceRecords',
  'guidanceLogs', 'studentLogs', 'bFormRecords', 'bRecords', 'interviews'
];

const extractAllCounselingRecords = (docData, resolveSeatNum, extraRecords = []) => {
  const collected = [];
  const pushItem = (item, fallbackStuKey = null, sourceKey = '') => {
    if (!item || typeof item !== 'object') return;
    if (Array.isArray(item)) {
      item.forEach(sub => pushItem(sub, fallbackStuKey, sourceKey));
      return;
    }
    const candidateRefs = [
      item.studentNum, item.studentNumber, item.seatNumber, item.stuNum,
      item.studentId, item.stuId, item.number, item.student,
      item.studentName, item.name, item.targetStudent, item.mainStudent,
      fallbackStuKey
    ];
    let resolvedNum = null;
    let firstRawRef = null;
    for (const ref of candidateRefs) {
      if (ref === null || ref === undefined || ref === '') continue;
      if (firstRawRef === null) firstRawRef = ref;
      const matched = resolveSeatNum(ref);
      if (matched !== null) {
        resolvedNum = matched;
        break;
      }
    }

    const rawRelated = ensureArray(item.related).length > 0
      ? ensureArray(item.related)
      : ensureArray(item.relatedStudents).length > 0
        ? ensureArray(item.relatedStudents)
        : ensureArray(item.relatedIds);
    const resolvedRelated = rawRelated.map(resolveSeatNum).filter(v => v !== null);
    const rawType = sanitizeStr(item.type || item.category || (sourceKey.toLowerCase().includes('b') ? 'B表' : ''));
    const normalizedType = rawType.includes('B') || rawType.includes('b') || rawType.includes('正式') ? 'B表' : '日常';
    const content = sanitizeStr(item.content ?? item.summary ?? item.detail ?? item.note ?? item.description ?? item.text);
    const action = sanitizeStr(item.action ?? item.followUp ?? item.followUpAction ?? item.nextStep ?? item.handling ?? item.result);
    if (!content && !action) return;

    collected.push({
      ...item,
      id: item.id ? String(item.id) : `c-${collected.length}-${sanitizeStr(item.date)}-${resolvedNum ?? ''}`,
      studentNum: resolvedNum !== null ? resolvedNum : (firstRawRef !== null ? firstRawRef : null),
      date: sanitizeStr(item.date || item.createdAt || getTodayStr()),
      type: normalizedType,
      content,
      action,
      related: resolvedRelated
    });
  };

  if (docData && typeof docData === 'object') {
    COUNSEL_FIELD_KEYS.forEach(fieldKey => {
      const val = docData[fieldKey];
      if (!val) return;
      if (Array.isArray(val)) {
        val.forEach(item => pushItem(item, null, fieldKey));
      } else if (typeof val === 'object') {
        Object.entries(val).forEach(([k, v]) => {
          if (Array.isArray(v)) {
            v.forEach(item => pushItem(item, k, fieldKey));
          } else if (v && typeof v === 'object') {
            pushItem(v, k, fieldKey);
          }
        });
      }
    });
  }

  extraRecords.forEach(item => pushItem(item, null, 'subcollection'));

  const seen = new Set();
  const deduped = [];
  for (const r of collected) {
    const sig = `${r.date}|${String(r.studentNum ?? '')}|${r.content}|${r.action}`;
    const key = r.id && !r.id.startsWith('c-') ? `id:${r.id}` : `sig:${sig}`;
    if (seen.has(key) || seen.has(`sig:${sig}`)) continue;
    seen.add(key);
    seen.add(`sig:${sig}`);
    deduped.push(r);
  }
  return deduped.sort((a, b) => String(b.date).localeCompare(String(a.date)));
};

// ============================================================================
// 段考大屏預設資料與時間／請假判斷工具
// ============================================================================
const EXAM_PERIOD_DEFAULT_TIMES = [
  { period: 1, start: '08:20', end: '09:05' },
  { period: 2, start: '09:15', end: '10:00' },
  { period: 3, start: '10:15', end: '11:00' },
  { period: 4, start: '11:10', end: '11:55' },
  { period: 5, start: '13:15', end: '14:00' },
  { period: 6, start: '14:10', end: '14:55' },
  { period: 7, start: '15:15', end: '16:00' }
];

const parseTimeStrToMins = (timeStr) => {
  const m = String(timeStr || '').trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
};

const addMinutesToTimeStr = (timeStr, deltaMins) => {
  const base = parseTimeStrToMins(timeStr);
  if (base === null) return String(timeStr || '');
  const total = Math.max(0, Math.min(23 * 60 + 59, base + Number(deltaMins || 0)));
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};

const getExamDurationMins = (start, end) => {
  const s = parseTimeStrToMins(start);
  const e = parseTimeStrToMins(end);
  if (s === null || e === null || e <= s) return 0;
  return e - s;
};

const isWritingPeriod = (p) =>
  Boolean(p && (p.isWriting || /作文|寫作/.test(String(p.subject || ''))));

const isSpecialDurationPeriod = (p) => {
  if (!p) return false;
  if (isWritingPeriod(p)) return true;
  const dur = getExamDurationMins(p.start, p.end);
  return p.type === 'exam' && dur >= 50;
};

const isStudentOnLeaveForPeriod = (rec, periodNum) => {
  if (!rec || rec.status !== 'leave') return false;
  if (rec.leaveAllDay !== false) return true;
  const target = Number(periodNum);
  const s = Math.min(Number(rec.leaveStartPeriod) || 1, Number(rec.leaveEndPeriod) || 8);
  const e = Math.max(Number(rec.leaveStartPeriod) || 1, Number(rec.leaveEndPeriod) || 8);
  if (Number.isNaN(target)) return true;
  return target >= s && target <= e;
};

const formatExamDayShortLabel = (dateStr) => {
  if (!dateStr) return '未設日期';
  const dt = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return String(dateStr);
  const wk = ['日', '一', '二', '三', '四', '五', '六'][dt.getDay()];
  return `${dt.getMonth() + 1}/${dt.getDate()}（${wk}）`;
};

const formatDurationCountdown = (totalSec) => {
  const sec = Math.max(0, Math.floor(Number(totalSec) || 0));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

const buildBlankExamDay = (dateStr) => ({
  id: `day-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  date: dateStr || getTodayStr(),
  periods: EXAM_PERIOD_DEFAULT_TIMES.map(t => ({
    period: t.period,
    type: t.period % 2 === 1 ? 'study' : 'exam',
    subject: t.period % 2 === 1 ? '自習' : '',
    start: t.start,
    end: t.end,
    isWriting: false
  }))
});

const DEFAULT_EXAM_SCHEDULE = {
  title: '115 學年度第 1 學期 第 2 次定期考查',
  notes: '請將手機關機並放置走廊，桌墊下清空；選擇題請用 2B 鉛筆畫卡，非選題請用黑色原子筆作答。',
  days: [
    {
      id: 'exam-115-1-2-d1',
      date: '2026-12-02',
      periods: [
        { period: 1, type: 'study', subject: '自習', start: '08:20', end: '09:05', isWriting: false },
        { period: 2, type: 'exam', subject: '數學', start: '09:15', end: '10:00', isWriting: false },
        { period: 3, type: 'study', subject: '自習', start: '10:15', end: '11:00', isWriting: false },
        { period: 4, type: 'exam', subject: '英語', start: '11:10', end: '11:55', isWriting: false },
        { period: 5, type: 'study', subject: '自習', start: '13:15', end: '14:00', isWriting: false },
        { period: 6, type: 'exam', subject: '社會', start: '14:10', end: '14:55', isWriting: false },
        { period: 7, type: 'exam', subject: '寫作測驗', start: '15:15', end: '16:05', isWriting: true }
      ]
    },
    {
      id: 'exam-115-1-2-d2',
      date: '2026-12-03',
      periods: [
        { period: 1, type: 'study', subject: '自習', start: '08:20', end: '09:05', isWriting: false },
        { period: 2, type: 'exam', subject: '國文', start: '09:15', end: '10:00', isWriting: false },
        { period: 3, type: 'study', subject: '自習', start: '10:15', end: '11:00', isWriting: false },
        { period: 4, type: 'exam', subject: '自然', start: '11:10', end: '11:55', isWriting: false },
        { period: 5, type: 'class', subject: '正常上課', start: '13:15', end: '14:00', isWriting: false },
        { period: 6, type: 'class', subject: '正常上課', start: '14:10', end: '14:55', isWriting: false },
        { period: 7, type: 'class', subject: '正常上課', start: '15:15', end: '16:00', isWriting: false }
      ]
    }
  ]
};

const normalizeExamSchedule = (raw) => {
  const src = raw && typeof raw === 'object' ? raw : DEFAULT_EXAM_SCHEDULE;
  const rawDays = Array.isArray(src.days) && src.days.length > 0 ? src.days : DEFAULT_EXAM_SCHEDULE.days;
  const days = rawDays.map((d, dIdx) => {
    const rawPeriods = Array.isArray(d?.periods) ? d.periods : [];
    const periods = EXAM_PERIOD_DEFAULT_TIMES.map((def, idx) => {
      const found = rawPeriods.find(p => Number(p?.period) === def.period) || rawPeriods[idx] || {};
      const type = ['exam', 'study', 'class'].includes(found.type) ? found.type : 'exam';
      const subject = sanitizeStr(found.subject) || (type === 'study' ? '自習' : type === 'class' ? '正常上課' : '');
      const isWriting = Boolean(found.isWriting || /作文|寫作/.test(subject));
      const start = parseTimeStrToMins(found.start) !== null ? String(found.start).trim() : def.start;
      const defaultEnd = isWriting ? addMinutesToTimeStr(start, 50) : def.end;
      const end = parseTimeStrToMins(found.end) !== null ? String(found.end).trim() : defaultEnd;
      return { period: def.period, type, subject, start, end, isWriting };
    });
    return {
      id: sanitizeStr(d?.id) || `day-${dIdx + 1}`,
      date: sanitizeStr(d?.date) || getTodayStr(),
      periods
    };
  });
  return {
    title: sanitizeStr(src.title) || DEFAULT_EXAM_SCHEDULE.title,
    notes: typeof src.notes === 'string' ? src.notes : DEFAULT_EXAM_SCHEDULE.notes,
    days
  };
};

// ============================================================================
// 共用列印卡片元件 (職位 45% / 學生 55%，緊湊不跨頁)
// ============================================================================
function PrintableRoleCard({ role, students }) {
  const assignees = ensureArray(role?.assignees);
  return (
    <div className="print-avoid-break flex border border-slate-400 rounded-md overflow-hidden mb-1.5 text-xs bg-white">
      <div className="w-[45%] bg-slate-100 px-2 py-1.5 font-black text-slate-800 border-r border-slate-400 flex items-center">
        <span className="leading-tight">{role.name}</span>
      </div>
      <div className="w-[55%] px-2 py-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-bold text-slate-900">
        {assignees.length === 0 ? (
          <span className="text-slate-300 font-normal">（未指派）</span>
        ) : (
          assignees.map((n, i) => {
            const stu = students.find(s => String(s.number) === String(n));
            return (
              <span key={i} className="whitespace-nowrap">
                {stu ? `${stu.number} ${stu.name}` : n}
              </span>
            );
          })
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 模組 1：早自習點名／作業與收件看板 (AttendanceBoard)
// 透過 boardScope 拆分：「attendance」純點名、「collection」純聯絡簿與作業收件
// ============================================================================
function AttendanceBoard({
  students, seats, blockedSeats, gridCols, attendanceData, onUpdateAttendance,
  classTitle, seatingSourceLabel, showToast, openConfirm, verifyPassword, isAdmin,
  lineConfig, onUpdateLineConfig, boardScope = 'attendance'
}) {
  const isCollectionScope = boardScope === 'collection';
  const hasInitialCollections =
    Array.isArray(attendanceData?.collections) && attendanceData.collections.some(c => !c.archived);
  const [now, setNow] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(getTodayStr());
  const [mode, setMode] = useState(isCollectionScope ? (hasInitialCollections ? 'collect' : 'contact') : 'late');
  const [isTeacherView, setIsTeacherView] = useState(true);
  const [editingStudent, setEditingStudent] = useState(null);
  const [popEffects, setPopEffects] = useState({});

  const [isScreenLocked, setIsScreenLocked] = useState(!isAdmin);
  const [showUnlockModal, setShowUnlockModal] = useState(false);
  const [unlockPwd, setUnlockPwd] = useState('');
  const [unlockErr, setUnlockErr] = useState('');

  const [studentSelfLateTarget, setStudentSelfLateTarget] = useState(null);
  const [leaveTypeTarget, setLeaveTypeTarget] = useState(null);
  const [lateFollowUpTarget, setLateFollowUpTarget] = useState(null);
  const [shieldTargetStudent, setShieldTargetStudent] = useState(null);

  const [showEditMemoModal, setShowEditMemoModal] = useState(false);
  const [memoEditDate, setMemoEditDate] = useState(getTodayStr());
  const [memoDraft, setMemoDraft] = useState('');

  const [activeCollectionId, setActiveCollectionId] = useState(null);
  const [newCollectionTitle, setNewCollectionTitle] = useState('');
  const [reportStatus, setReportStatus] = useState('idle');
  const [showSpeedReportModal, setShowSpeedReportModal] = useState(false);
  const [speedReportLateAsAbsent, setSpeedReportLateAsAbsent] = useState([]);
  const [notifyLineOnSpeedReport, setNotifyLineOnSpeedReport] = useState(true);

  // 各班獨立 LINE 官方帳號通知與設定狀態
  const [showLineModal, setShowLineModal] = useState(false);
  const [lineModalTab, setLineModalTab] = useState(isCollectionScope ? 'missing' : 'notify'); // 'notify' | 'missing' | 'settings'
  const [lineSending, setLineSending] = useState(false);
  const [lineDraftUrl, setLineDraftUrl] = useState(lineConfig?.gasUrl || '');
  const [lineDraftAutoArrive, setLineDraftAutoArrive] = useState(lineConfig?.autoNotifyOnArrive !== false);
  const [notifyLineOnArrive, setNotifyLineOnArrive] = useState(true);

  // 缺交催交（合併同學生多項缺交為 1 則推播＋額度預覽＋已綁定名單檢視）
  const [selectedMissingColIds, setSelectedMissingColIds] = useState([]);
  const [includeMissingContactInLine, setIncludeMissingContactInLine] = useState(false);
  const [selectedMissingStudentNums, setSelectedMissingStudentNums] = useState([]);
  const [customMissingFooter, setCustomMissingFooter] = useState('再麻煩爸爸/媽媽協助提醒孩子於明日補交，感謝您的配合！');
  const [showBoundListInLineModal, setShowBoundListInLineModal] = useState(false);

  // 從 GAS 試算表同步「實際已綁定 LINE 的家長名單」（避免只看通訊錄欄位誤顯示 0 人）
  const [gasBoundSyncing, setGasBoundSyncing] = useState(false);
  const [gasBoundError, setGasBoundError] = useState('');
  const [gasBoundInfo, setGasBoundInfo] = useState(() => ({
    numbers: Array.isArray(lineConfig?.boundNumbers)
      ? lineConfig.boundNumbers.map(Number).filter(n => !Number.isNaN(n))
      : [],
    counts: lineConfig?.boundCounts && typeof lineConfig.boundCounts === 'object' ? lineConfig.boundCounts : {},
    syncedAt: lineConfig?.boundSyncedAt || ''
  }));

  // 簡潔整合版焦點頁籤（依分頁只顯示對應的 2 個頁籤，避免畫面雜亂）
  const [focusTab, setFocusTab] = useState(isCollectionScope ? (hasInitialCollections ? 'collect' : 'contact') : 'late'); // 'late' | 'contact' | 'collect' | 'shield'
  const [isFocusPanelCollapsed, setIsFocusPanelCollapsed] = useState(false);

  // 移除提前宣告的重複 useEffect，並補回切換班級／雲端載入時同步 LINE 設定與 GAS 綁定名單
  useEffect(() => {
    setLineDraftUrl(lineConfig?.gasUrl || '');
    setLineDraftAutoArrive(lineConfig?.autoNotifyOnArrive !== false);
  }, [lineConfig]);

  useEffect(() => {
    setGasBoundInfo({
      numbers: Array.isArray(lineConfig?.boundNumbers)
        ? lineConfig.boundNumbers.map(Number).filter(n => !Number.isNaN(n))
        : [],
      counts: lineConfig?.boundCounts && typeof lineConfig.boundCounts === 'object' ? lineConfig.boundCounts : {},
      syncedAt: lineConfig?.boundSyncedAt || ''
    });
  }, [lineConfig?.boundNumbers, lineConfig?.boundCounts, lineConfig?.boundSyncedAt]);

  const [undoStack, setUndoStack] = useState([]);

  const pushUndo = (label) => {
    const snapshot = JSON.parse(JSON.stringify(attendanceData || { records: {}, stats: {} }));
    setUndoStack(prev => [{ id: Date.now() + Math.random(), label, snapshot }, ...prev].slice(0, 15));
  };

  const handleUndoLastAction = () => {
    if (isScreenLocked || undoStack.length === 0) return;
    const [latest, ...rest] = undoStack;
    onUpdateAttendance(latest.snapshot);
    setUndoStack(rest);
    showToast(`↩️ 已恢復上一動：${latest.label}`);
  };

  // 切換班級時清空復原堆疊與缺交勾選暫存，避免跨班誤套用舊資料
  useEffect(() => {
    setUndoStack([]);
    setSelectedMissingColIds([]);
    setIncludeMissingContactInLine(false);
    setSelectedMissingStudentNums([]);
    setGasBoundError('');
  }, [classTitle]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (isScreenLocked || undoStack.length === 0) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        const tag = document.activeElement?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        e.preventDefault();
        handleUndoLastAction();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isScreenLocked, undoStack]);

  // 無聲廣播與代調課狀態
  const [sheetBroadcasts, setSheetBroadcasts] = useState([]);
  const [sheetScheduleChanges, setSheetScheduleChanges] = useState([]);
  const [sheetScheduleDates, setSheetScheduleDates] = useState([]);
  const [sheetTaskStatus, setSheetTaskStatus] = useState({
    updatedDate: '',
    updatedTime: '',
    quickReport: null,
    quickReportTime: '',
    lunch: null,
    lunchTime: ''
  });
  const [sheetDebugInfo, setSheetDebugInfo] = useState(null);
  const [showScheduleDebug, setShowScheduleDebug] = useState(false);
  const [broadcastSyncing, setBroadcastSyncing] = useState(false);
  const [broadcastError, setBroadcastError] = useState('');
  const [broadcastLastSync, setBroadcastLastSync] = useState('');
  const [broadcastLayoutMode, setBroadcastLayoutMode] = useState('grid');
  const [broadcastActiveDeptTab, setBroadcastActiveDeptTab] = useState('全部');
  const [broadcastDetailModal, setBroadcastDetailModal] = useState(null);

  // 平日定時提醒彈窗狀態（08:15 速報表、12:20 小當家）
  const [activeReminder, setActiveReminder] = useState(null);
  const [snoozeUntil, setSnoozeUntil] = useState({ quickReport: 0, lunch: 0 });

  const [boardView, setBoardView] = useState('compact');
  const seatingSectionRef = useRef(null);

  const scrollToSeating = () => {
    if (boardView === 'broadcast') {
      setBoardView('compact');
      setTimeout(() => {
        seatingSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    } else {
      seatingSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  // 呼叫該班專屬 Google Apps Script Web App，由該班自己的 LINE 官方帳號推播給對應家長
  const sendLineNotifications = async (notifications, silent = false) => {
    const gasUrl = (lineConfig?.gasUrl || '').trim();
    if (!gasUrl) {
      if (!silent) showToast('⚠️ 本班尚未設定 LINE 官方帳號串接網址，請點「LINE 通知 → 設定」');
      return false;
    }
    if (!Array.isArray(notifications) || notifications.length === 0) return false;
    setLineSending(true);
    try {
      await fetch(gasUrl, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          classTitle,
          date: selectedDate,
          notifications
        })
      });
      if (!silent) showToast(`💬 已透過本班 LINE 官方帳號送出 ${notifications.length} 則家長通知！`);
      return true;
    } catch (err) {
      console.error('LINE 推播失敗：', err);
      if (!silent) showToast('❌ LINE 通知發送失敗，請檢查網路或 GAS 網址');
      return false;
    } finally {
      setLineSending(false);
    }
  };

  const handleSaveLineConfig = (e) => {
    e.preventDefault();
    if (!onUpdateLineConfig) return;
    const nextUrl = lineDraftUrl.trim();
    const isSameUrl = nextUrl && nextUrl === (lineConfig?.gasUrl || '').trim();
    onUpdateLineConfig({
      ...(isSameUrl ? lineConfig : {}),
      gasUrl: nextUrl,
      autoNotifyOnArrive: !!lineDraftAutoArrive,
      ...(isSameUrl ? {} : { boundNumbers: [], boundCounts: {}, boundSyncedAt: '' })
    });
    if (!isSameUrl) {
      setGasBoundInfo({ numbers: [], counts: {}, syncedAt: '' });
      setGasBoundError('');
    }
    showToast(nextUrl ? `✅ 已儲存【${classTitle}】專屬 LINE 官方帳號設定！` : '🗑️ 已清除本班 LINE 串接網址');
    setLineModalTab(isCollectionScope ? 'missing' : 'notify');
  };

  const handleCopyLineSummaryText = async () => {
    const lines = [
      `【${classTitle} ${selectedDate} 早自習關心通知】`,
      ...lateNotArrivedList.map(
        s => `• ${s.number}號 ${s.name}：爸爸/媽媽早安，想跟您確認一下～目前孩子還沒進到教室，再麻煩爸爸/媽媽協助確認動向與安全，謝謝您！`
      )
    ];
    const txt = lines.join('\n');
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(txt);
      showToast('📋 已複製未到校通知文案，可直接貼上 LINE 傳送！');
    } catch (_) {
      showToast('⚠️ 複製失敗，請手動選取文字');
    }
  };

  // 幸運抽籤狀態與動畫計時器
  const [showDrawModal, setShowDrawModal] = useState(false);
  const [drawCount, setDrawCount] = useState(1);
  const [drawGender, setDrawGender] = useState('all');
  const [drawExcludeAbsent, setDrawExcludeAbsent] = useState(true);
  const [drawNoRepeat, setDrawNoRepeat] = useState(true);
  const [drawnHistory, setDrawnHistory] = useState([]);
  const [isDrawing, setIsDrawing] = useState(false);
  const [rollingPreview, setRollingPreview] = useState([]);
  const [drawWinners, setDrawWinners] = useState([]);
  const drawTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (drawTimerRef.current) clearTimeout(drawTimerRef.current);
    };
  }, []);

  useEffect(() => {
    setIsScreenLocked(!isAdmin);
  }, [isAdmin]);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // 自動連線抓取 Google 試算表無聲廣播、代調課與速報表/小當家狀態
  const loadSchoolBroadcasts = async (isManual = false) => {
    setBroadcastSyncing(true);
    setBroadcastError('');
    try {
      const targetCode = getClassCodeDigits(classTitle);
      const cleanTitle = normalizeFullWidth(classTitle).trim();
      const candidateSheets = Array.from(
        new Set([targetCode, targetCode ? `${targetCode}班` : '', cleanTitle].filter(Boolean))
      );

      const fetchRowsByUrl = async (url, type) => {
        const resp = await fetch(`${url}&_t=${Date.now()}`, { cache: 'no-store' });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const txt = await resp.text();
        if (!txt || txt.trim().startsWith('<!DOCTYPE html') || txt.trim().startsWith('<html')) {
          throw new Error('回傳非資料格式（請確認試算表公開權限）');
        }
        return type === 'gviz-json' ? parseGvizJsonToRows(txt) : parseCSVRows(txt);
      };

      let bestParsed = null;
      let usedSource = '';
      let lastErr = null;

      // 1. 優先嘗試無損的 export-csv（gid=BROADCAST_SHEET_GID），避免 gviz 自動丟棄混合型別儲存格
      try {
        const exportUrl = buildBroadcastSheetUrl('export-csv', { gid: BROADCAST_SHEET_GID });
        const rows = await fetchRowsByUrl(exportUrl, 'export-csv');
        if (rows && rows.length > 0) {
          const parsed = parseSchoolSheetRows(rows, classTitle);
          if (!targetCode || parsed.debugInfo.detectedClasses.includes(targetCode)) {
            bestParsed = parsed;
            usedSource = `預設分頁(export-csv)`;
          } else {
            bestParsed = parsed;
            usedSource = `預設分頁(export-csv・待比對分頁)`;
          }
        }
      } catch (err) {
        lastErr = err;
      }

      // 2. 若尚未確認命中本班分頁，依各班分頁名稱（sheet=803 等）用 headers=0 抓取
      if (!usedSource || usedSource.includes('待比對分頁')) {
        for (const sheetName of candidateSheets) {
          for (const type of ['gviz-csv', 'gviz-json']) {
            try {
              const url = buildBroadcastSheetUrl(type, { sheetName });
              const rows = await fetchRowsByUrl(url, type);
              if (!rows || rows.length === 0) continue;
              const parsed = parseSchoolSheetRows(rows, classTitle);
              if (targetCode && parsed.debugInfo.detectedClasses.includes(targetCode)) {
                bestParsed = parsed;
                usedSource = `分頁「${sheetName}」(${type})`;
                break;
              }
              if (!bestParsed) {
                bestParsed = parsed;
                usedSource = `預設分頁(${type})`;
              }
            } catch (err) {
              lastErr = err;
            }
          }
          if (usedSource.startsWith('分頁「')) break;
        }
      }

      // 3. 若以上皆失敗，退回預設 gid 的 gviz 讀取
      if (!bestParsed) {
        for (const type of ['gviz-csv', 'gviz-json']) {
          try {
            const url = buildBroadcastSheetUrl(type, { gid: BROADCAST_SHEET_GID });
            const rows = await fetchRowsByUrl(url, type);
            if (rows && rows.length > 0) {
              bestParsed = parseSchoolSheetRows(rows, classTitle);
              usedSource = `gid:${BROADCAST_SHEET_GID} (${type})`;
              break;
            }
          } catch (err) {
            lastErr = err;
          }
        }
      }

      if (!bestParsed) throw lastErr || new Error('無法讀取試算表內容');

      setSheetBroadcasts(bestParsed.broadcasts);
      setSheetScheduleChanges(bestParsed.scheduleChanges);
      setSheetScheduleDates(bestParsed.scheduleDates);
      setSheetTaskStatus(bestParsed.sheetStatus || {
        updatedDate: '',
        updatedTime: '',
        quickReport: null,
        quickReportTime: '',
        lunch: null,
        lunchTime: ''
      });
      setSheetDebugInfo({
        ...bestParsed.debugInfo,
        source: usedSource,
        sheetStatus: bestParsed.sheetStatus
      });
      const t = new Date();
      setBroadcastLastSync(`${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`);
      if (isManual) {
        const st = bestParsed.sheetStatus || {};
        const qrText = st.quickReport === 'done'
          ? `速報表已填${st.quickReportTime ? `(${st.quickReportTime})` : ''}`
          : st.quickReport === 'pending' ? '速報表未填' : '速報表未偵測';
        const luText = st.lunch === 'done'
          ? `小當家已填${st.lunchTime ? `(${st.lunchTime})` : ''}`
          : st.lunch === 'pending' ? '小當家未填' : '小當家未偵測';
        showToast(`✅ 已同步 ${usedSource}｜日期:${st.updatedDate || '未偵測'}・${qrText}・${luText}`);
      }
    } catch (err) {
      console.warn('Broadcast sheet fetch error:', err);
      setBroadcastError(err?.message || '讀取失敗');
    } finally {
      setBroadcastSyncing(false);
    }
  };

  useEffect(() => {
    if (isCollectionScope) return;
    loadSchoolBroadcasts(false);
    const interval = setInterval(() => loadSchoolBroadcasts(false), 60000);
    const handleFocusSync = () => loadSchoolBroadcasts(false);
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') loadSchoolBroadcasts(false);
    };
    window.addEventListener('focus', handleFocusSync);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', handleFocusSync);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [classTitle, isCollectionScope]);

  const records = attendanceData?.records || {};
  const stats = attendanceData?.stats || {};
  const dailyMemos = attendanceData?.dailyMemos || {};
  const currentMemoObj = dailyMemos[selectedDate] || (selectedDate === getTodayStr() && attendanceData?.teacherMemo?.text ? attendanceData.teacherMemo : { text: '', updatedAt: '' });
  const collections = Array.isArray(attendanceData?.collections) ? attendanceData.collections : [];
  const activeCollections = useMemo(() => collections.filter(c => !c.archived), [collections]);
  const activeCollection = useMemo(
    () => activeCollections.find(c => c.id === activeCollectionId) || activeCollections[0] || null,
    [activeCollections, activeCollectionId]
  );

  const todayRecord = records[selectedDate] || { settled: false, noContactBook: false, students: {} };

  const realTodayStr = getTodayStr();
  const realTodayRecord = records[realTodayStr] || { settled: false, noContactBook: false, students: {} };
  const isSheetStatusForToday =
    sheetTaskStatus.updatedDate === realTodayStr ||
    (!sheetTaskStatus.updatedDate && sheetScheduleDates.includes(realTodayStr));
  const isTodayQuickReportDone = Boolean(
    realTodayRecord.quickReportSubmittedAt ||
    (isSheetStatusForToday && sheetTaskStatus.quickReport === 'done')
  );
  const isTodayLunchDone = Boolean(
    realTodayRecord.lunchFormDoneAt ||
    (isSheetStatusForToday && sheetTaskStatus.lunch === 'done')
  );

  const isSheetStatusForSelectedDate =
    sheetTaskStatus.updatedDate === selectedDate ||
    (!sheetTaskStatus.updatedDate && selectedDate === realTodayStr && sheetScheduleDates.includes(realTodayStr));
  const isSelectedQuickReportDone = Boolean(
    todayRecord.quickReportSubmittedAt ||
    (isSheetStatusForSelectedDate && sheetTaskStatus.quickReport === 'done')
  );
  const isSelectedLunchDone = Boolean(
    todayRecord.lunchFormDoneAt ||
    (isSheetStatusForSelectedDate && sheetTaskStatus.lunch === 'done')
  );

  const selectedQuickReportTimeLabel =
    todayRecord.quickReportSubmittedAt ||
    (isSheetStatusForSelectedDate && sheetTaskStatus.quickReport === 'done'
      ? (sheetTaskStatus.quickReportTime ? `表單 ${sheetTaskStatus.quickReportTime}` : '試算表已填')
      : '');
  const selectedLunchTimeLabel =
    todayRecord.lunchFormDoneAt ||
    (isSheetStatusForSelectedDate && sheetTaskStatus.lunch === 'done'
      ? (sheetTaskStatus.lunchTime ? `表單 ${sheetTaskStatus.lunchTime}` : '試算表已填')
      : '');
  const todayQuickReportTimeLabel =
    realTodayRecord.quickReportSubmittedAt ||
    (isSheetStatusForToday && sheetTaskStatus.quickReport === 'done'
      ? (sheetTaskStatus.quickReportTime ? `表單 ${sheetTaskStatus.quickReportTime}` : '試算表已填')
      : '');
  const todayLunchTimeLabel =
    realTodayRecord.lunchFormDoneAt ||
    (isSheetStatusForToday && sheetTaskStatus.lunch === 'done'
      ? (sheetTaskStatus.lunchTime ? `表單 ${sheetTaskStatus.lunchTime}` : '試算表已填')
      : '');

  useEffect(() => {
    setReportStatus('idle');
  }, [selectedDate]);

  const syncedSheetDate =
    sheetTaskStatus.updatedDate ||
    (sheetScheduleDates.includes(realTodayStr) ? realTodayStr : '');
  const syncedDateQuickReportAt = syncedSheetDate ? (records[syncedSheetDate]?.quickReportSubmittedAt || '') : '';
  const syncedDateLunchAt = syncedSheetDate ? (records[syncedSheetDate]?.lunchFormDoneAt || '') : '';
  useEffect(() => {
    if (isCollectionScope || !syncedSheetDate) return;
    const sheetQuickVal = sheetTaskStatus.quickReportTime ? `表單 ${sheetTaskStatus.quickReportTime}` : '試算表已填';
    const sheetLunchVal = sheetTaskStatus.lunchTime ? `表單 ${sheetTaskStatus.lunchTime}` : '試算表已填';
    const canUpgradeQuick = Boolean(sheetTaskStatus.quickReportTime) && syncedDateQuickReportAt === '試算表已填';
    const canUpgradeLunch = Boolean(sheetTaskStatus.lunchTime) && syncedDateLunchAt === '試算表已填';
    const needQuick = sheetTaskStatus.quickReport === 'done' && (!syncedDateQuickReportAt || canUpgradeQuick);
    const needLunch = sheetTaskStatus.lunch === 'done' && (!syncedDateLunchAt || canUpgradeLunch);
    if (!needQuick && !needLunch) return;
    onUpdateAttendance(prev => {
      const prevRecords = prev?.records || {};
      const prevRec = prevRecords[syncedSheetDate] || { settled: false, noContactBook: false, students: {} };
      const curQuick = prevRec.quickReportSubmittedAt || '';
      const curLunch = prevRec.lunchFormDoneAt || '';
      const stillNeedQuick = sheetTaskStatus.quickReport === 'done' && (!curQuick || (Boolean(sheetTaskStatus.quickReportTime) && curQuick === '試算表已填'));
      const stillNeedLunch = sheetTaskStatus.lunch === 'done' && (!curLunch || (Boolean(sheetTaskStatus.lunchTime) && curLunch === '試算表已填'));
      if (!stillNeedQuick && !stillNeedLunch) return prev;
      return {
        ...prev,
        records: {
          ...prevRecords,
          [syncedSheetDate]: {
            ...prevRec,
            ...(stillNeedQuick ? { quickReportSubmittedAt: sheetQuickVal } : {}),
            ...(stillNeedLunch ? { lunchFormDoneAt: sheetLunchVal } : {})
          }
        }
      };
    });
  }, [
    syncedSheetDate,
    sheetTaskStatus.quickReport,
    sheetTaskStatus.quickReportTime,
    sheetTaskStatus.lunch,
    sheetTaskStatus.lunchTime,
    syncedDateQuickReportAt,
    syncedDateLunchAt
  ]);

  const handleMarkDailyTaskDone = (type, targetDate = getTodayStr()) => {
    const fieldName = type === 'quickReport' ? 'quickReportSubmittedAt' : 'lunchFormDoneAt';
    const d = new Date();
    const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    onUpdateAttendance(prev => {
      const prevRecords = prev?.records || {};
      const prevRec = prevRecords[targetDate] || { settled: false, noContactBook: false, students: {} };
      return {
        ...prev,
        records: {
          ...prevRecords,
          [targetDate]: {
            ...prevRec,
            [fieldName]: hm
          }
        }
      };
    });
    return hm;
  };

  const handleUnmarkDailyTaskDone = (type, targetDate = getTodayStr()) => {
    const fieldName = type === 'quickReport' ? 'quickReportSubmittedAt' : 'lunchFormDoneAt';
    onUpdateAttendance(prev => {
      const prevRecords = prev?.records || {};
      const prevRec = prevRecords[targetDate];
      if (!prevRec) return prev;
      const nextRec = { ...prevRec };
      delete nextRec[fieldName];
      return {
        ...prev,
        records: {
          ...prevRecords,
          [targetDate]: nextRec
        }
      };
    });
  };

  const handleSnoozeReminder = (type, minutes = 10) => {
    setSnoozeUntil(prev => ({ ...prev, [type]: Date.now() + minutes * 60 * 1000 }));
    setActiveReminder(null);
  };

  useEffect(() => {
    if (isCollectionScope) return;
    const checkReminders = () => {
      if (activeReminder?.isPreview) return;
      const cur = new Date();
      const day = cur.getDay();
      if (day === 0 || day === 6) {
        if (activeReminder) setActiveReminder(null);
        return;
      }

      const nowMs = cur.getTime();
      const mins = cur.getHours() * 60 + cur.getMinutes();
      const inQuickReportWindow = mins >= 8 * 60 + 15 && mins <= 9 * 60;
      const inLunchWindow = mins >= 12 * 60 + 20 && mins <= 13 * 60;

      if (activeReminder?.type === 'quickReport' && (isTodayQuickReportDone || !inQuickReportWindow)) {
        setActiveReminder(null);
        return;
      }
      if (activeReminder?.type === 'lunch' && (isTodayLunchDone || !inLunchWindow)) {
        setActiveReminder(null);
        return;
      }

      if (!activeReminder) {
        if (inQuickReportWindow && !isTodayQuickReportDone && nowMs >= snoozeUntil.quickReport) {
          setActiveReminder({ type: 'quickReport', isPreview: false });
          return;
        }
        if (inLunchWindow && !isTodayLunchDone && nowMs >= snoozeUntil.lunch) {
          setActiveReminder({ type: 'lunch', isPreview: false });
          return;
        }
      }
    };

    checkReminders();
    const timer = setInterval(checkReminders, 15000);
    return () => clearInterval(timer);
  }, [isTodayQuickReportDone, isTodayLunchDone, snoozeUntil, activeReminder]);

  const studentMap = useMemo(() => {
    const map = {};
    students.forEach(s => {
      if (s.number !== undefined) map[String(s.number)] = s;
      if (s.id !== undefined) map[String(s.id)] = s;
    });
    return map;
  }, [students]);

  const studentBroadcastMap = useMemo(() => {
    const map = {};
    sheetBroadcasts.forEach(item => {
      const matches = matchStudentsInBroadcast(item.content, classTitle, students);
      matches.forEach(({ num, reasons }) => {
        const key = String(num);
        if (!map[key]) map[key] = [];
        map[key].push({ ...item, matchReasons: reasons });
      });
    });
    return map;
  }, [sheetBroadcasts, classTitle, students]);

  const broadcastsByDept = useMemo(() => {
    const grouped = { 教務處: [], 學務處: [], 總務處: [], 輔導室: [], 其他: [] };
    sheetBroadcasts.forEach(item => {
      if (grouped[item.department]) grouped[item.department].push(item);
      else grouped.其他.push(item);
    });
    return grouped;
  }, [sheetBroadcasts]);

  const todayScheduleChanges = useMemo(
    () => sheetScheduleChanges.filter(ch => ch.date === selectedDate),
    [sheetScheduleChanges, selectedDate]
  );
  const upcomingScheduleChanges = useMemo(
    () => sheetScheduleChanges.filter(ch => ch.date !== selectedDate),
    [sheetScheduleChanges, selectedDate]
  );
  const litBroadcastStudentList = useMemo(
    () => Object.keys(studentBroadcastMap).map(k => studentMap[k]).filter(Boolean),
    [studentBroadcastMap, studentMap]
  );
  const classRelevantBroadcastCount = useMemo(
    () => sheetBroadcasts.filter(b => b.isClassRelevant).length,
    [sheetBroadcasts]
  );

  const weekDates = useMemo(() => getWeekDates(selectedDate), [selectedDate]);
  const weekdaysMonToFri = useMemo(() => weekDates.slice(0, 5), [weekDates]);

  const weeklyLateMap = useMemo(() => {
    const counts = {};
    weekDates.forEach(d => {
      const dayRec = records[d]?.students || {};
      Object.entries(dayRec).forEach(([stuKey, info]) => {
        if (info?.status === 'late') counts[stuKey] = (counts[stuKey] || 0) + 1;
      });
    });
    return counts;
  }, [records, weekDates]);

  const getStat = (stuKey) => ({
    accumulatedLate: 0,
    streak: 0,
    shields: 0,
    ...(stats[stuKey] || {})
  });

  const timeHMS = now.toLocaleTimeString('zh-TW', { hour12: false });
  const timeHM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const dateLabel = now.toLocaleDateString('zh-TW', {
    year: 'numeric', month: 'long', day: 'numeric', weekday: 'long'
  });

  const triggerPop = (stuKey, text, tone = 'indigo') => {
    const id = Date.now() + Math.random();
    setPopEffects(prev => ({ ...prev, [stuKey]: { id, text, tone } }));
    setTimeout(() => {
      setPopEffects(prev => (prev[stuKey]?.id === id ? { ...prev, [stuKey]: null } : prev));
    }, 1100);
  };

  const handleToggleNoContactBook = () => {
    if (isScreenLocked) return;
    const nextVal = !todayRecord.noContactBook;
    pushUndo(nextVal ? '設為今日免收聯絡簿' : '恢復聯絡簿點名');
    onUpdateAttendance({
      ...attendanceData,
      records: { ...records, [selectedDate]: { ...todayRecord, noContactBook: nextVal } }
    });
    showToast(nextVal ? '✅ 已設定今日不用繳聯絡簿' : '📓 已恢復今日聯絡簿點名');
  };

  const handleMarkAllContactSubmitted = (submitted) => {
    if (isScreenLocked || todayRecord.noContactBook) return;
    pushUndo(submitted ? '全班聯絡簿標記已交' : '重設全班聯絡簿未交');
    const nextStudents = { ...(todayRecord.students || {}) };
    students.forEach(s => {
      const key = String(s.number);
      const prev = nextStudents[key] || { status: 'ontime', contactBookSubmitted: false };
      nextStudents[key] = { ...prev, contactBookSubmitted: submitted, contactBookMissing: !submitted };
    });
    onUpdateAttendance({
      ...attendanceData,
      records: { ...records, [selectedDate]: { ...todayRecord, students: nextStudents } }
    });
    showToast(submitted ? '✅ 已將全班標記為聯絡簿已繳交' : '↩️ 已重設聯絡簿繳交狀態');
  };

  const handleAddCollection = (e) => {
    e.preventDefault();
    if (isScreenLocked) return;
    const title = newCollectionTitle.trim();
    if (!title) return;
    const newItem = { id: `col-${Date.now()}`, title, date: selectedDate, submitted: [], archived: false };
    onUpdateAttendance({ ...attendanceData, collections: [newItem, ...collections] });
    setActiveCollectionId(newItem.id);
    setNewCollectionTitle('');
    setMode('collect');
    setFocusTab('collect');
    showToast(`📋 已新增收件項目「${title}」，點選座位即可登記已繳交`);
  };

  const handleOpenEditMemo = (dateStr = selectedDate) => {
    setMemoEditDate(dateStr);
    const existing = dailyMemos[dateStr]?.text || (dateStr === getTodayStr() ? attendanceData?.teacherMemo?.text || '' : '');
    setMemoDraft(existing);
    setShowEditMemoModal(true);
  };

  const handleSaveTeacherMemo = (e) => {
    e.preventDefault();
    const clean = memoDraft.trim();
    const updatedAt = clean ? `${new Date().toLocaleDateString('zh-TW')} ${timeHM}` : '';
    const nextDailyMemos = { ...dailyMemos };
    if (clean) nextDailyMemos[memoEditDate] = { text: clean, updatedAt };
    else delete nextDailyMemos[memoEditDate];
    const nextPayload = { ...attendanceData, dailyMemos: nextDailyMemos };
    if (memoEditDate === getTodayStr()) nextPayload.teacherMemo = { text: clean, updatedAt };
    onUpdateAttendance(nextPayload);
    setShowEditMemoModal(false);
    showToast(clean ? `📢 已儲存【${memoEditDate}】轉達備忘錄並同步大屏！` : `🗑️ 已清空【${memoEditDate}】轉達備忘錄`);
  };

  const handleConfirmStudentSelfLate = () => {
    if (!studentSelfLateTarget) return;
    const { student: stu, step } = studentSelfLateTarget;
    const key = String(stu.number);
    const currentDayStudents = { ...(todayRecord.students || {}) };
    const prev = currentDayStudents[key] || { status: 'ontime', contactBookSubmitted: false };

    if (step === 'arrived') {
      currentDayStudents[key] = { ...prev, status: 'late', time: timeHM };
      onUpdateAttendance({
        ...attendanceData,
        records: { ...records, [selectedDate]: { ...todayRecord, students: currentDayStudents } }
      });
      triggerPop(key, `⏰ ${timeHM} 已到校`, 'emerald');
      showToast(`⏰ ${stu.number}號 ${stu.name} 已登記到校時間（${timeHM}）`);
      if (lineConfig?.gasUrl && lineConfig?.autoNotifyOnArrive !== false) {
        sendLineNotifications([
          {
            type: 'arrived',
            studentNumber: stu.number,
            studentName: stu.name,
            parentLineId: stu.parentLineId || '',
            time: timeHM
          }
        ], true);
      }
    } else {
      currentDayStudents[key] = { ...prev, status: 'late', time: '' };
      onUpdateAttendance({
        ...attendanceData,
        records: { ...records, [selectedDate]: { ...todayRecord, students: currentDayStudents } }
      });
      triggerPop(key, '⏳ 已登記遲到', 'rose');
      showToast(`⏳ ${stu.number}號 ${stu.name} 已登記遲到（到校後請再點一次登記到校時間）`);
    }
    setStudentSelfLateTarget(null);
  };

  const handleSelectLeaveType = (student, leaveType, periodOpts = {}) => {
    if (!student || isScreenLocked) return;
    const isAllDay = periodOpts.leaveAllDay !== false;
    const startP = Math.min(Number(periodOpts.leaveStartPeriod) || 1, Number(periodOpts.leaveEndPeriod) || 8);
    const endP = Math.max(Number(periodOpts.leaveStartPeriod) || 1, Number(periodOpts.leaveEndPeriod) || 8);
    const periodLabel = isAllDay ? '整天' : (startP === endP ? `第${startP}節` : `${startP}-${endP}節`);
    pushUndo(`請假(${leaveType} ${periodLabel})：${student.number}號 ${student.name}`);
    const key = String(student.number);
    const currentDayStudents = { ...(todayRecord.students || {}) };
    const prev = currentDayStudents[key] || { status: 'ontime', contactBookSubmitted: false };
    currentDayStudents[key] = {
      ...prev,
      status: 'leave',
      leaveType,
      leaveAllDay: isAllDay,
      leaveStartPeriod: isAllDay ? 1 : startP,
      leaveEndPeriod: isAllDay ? 8 : endP,
      time: ''
    };
    onUpdateAttendance({
      ...attendanceData,
      records: { ...records, [selectedDate]: { ...todayRecord, students: currentDayStudents } }
    });
    triggerPop(key, `🏥 ${leaveType}(${periodLabel})`, 'violet');
    showToast(`🏥 已登記 ${student.number}號 ${student.name} ${leaveType}（${periodLabel}）`);
    setLeaveTypeTarget(null);
  };

  const handleLateFollowUpAction = (actionType, leaveType = '') => {
    if (!lateFollowUpTarget) return;
    const { student, customTime } = lateFollowUpTarget;
    pushUndo(`修改遲到狀態：${student.number}號 ${student.name}`);
    const key = String(student.number);
    const currentDayStudents = { ...(todayRecord.students || {}) };
    const prev = currentDayStudents[key] || { status: 'late', contactBookSubmitted: false };
    const next = { ...prev };

    if (actionType === 'arrived') {
      const arrivedTime = (customTime || timeHM).trim();
      next.status = 'late';
      next.time = arrivedTime;
      next.leaveType = '';
      triggerPop(key, `✅ ${arrivedTime} 已到校`, 'emerald');
      showToast(`✅ 已登記 ${student.number}號 ${student.name} 於 ${arrivedTime} 到校`);
      if (notifyLineOnArrive && lineConfig?.gasUrl) {
        sendLineNotifications([
          {
            type: 'arrived',
            studentNumber: student.number,
            studentName: student.name,
            parentLineId: student.parentLineId || '',
            time: arrivedTime
          }
        ], false);
      }
    } else if (actionType === 'leave') {
      const chosenType = leaveType || '事假';
      const isAllDay = lateFollowUpTarget.leaveAllDay !== false;
      const startP = Math.min(Number(lateFollowUpTarget.leaveStartPeriod) || 1, Number(lateFollowUpTarget.leaveEndPeriod) || 8);
      const endP = Math.max(Number(lateFollowUpTarget.leaveStartPeriod) || 1, Number(lateFollowUpTarget.leaveEndPeriod) || 8);
      const periodLabel = isAllDay ? '整天' : (startP === endP ? `第${startP}節` : `${startP}-${endP}節`);
      next.status = 'leave';
      next.leaveType = chosenType;
      next.leaveAllDay = isAllDay;
      next.leaveStartPeriod = isAllDay ? 1 : startP;
      next.leaveEndPeriod = isAllDay ? 8 : endP;
      next.time = '';
      triggerPop(key, `🏥 ${chosenType}(${periodLabel})`, 'violet');
      showToast(`🏥 已將 ${student.number}號 ${student.name} 改為${chosenType}（${periodLabel}）`);
    } else if (actionType === 'truant') {
      next.status = 'truant';
      next.leaveType = '';
      next.time = '';
      triggerPop(key, '🚨 曠課(未告知)', 'truant');
      showToast(`🚨 已將 ${student.number}號 ${student.name} 改為曠課（未告知）`);
    } else if (actionType === 'ontime') {
      next.status = 'ontime';
      next.leaveType = '';
      next.time = '';
      triggerPop(key, '✨ 恢復準時！', 'emerald');
      showToast(`✨ 已將 ${student.number}號 ${student.name} 恢復為準時`);
    }

    currentDayStudents[key] = next;
    onUpdateAttendance({
      ...attendanceData,
      records: { ...records, [selectedDate]: { ...todayRecord, students: currentDayStudents } }
    });
    setLateFollowUpTarget(null);
  };

  const handleSeatClick = (student) => {
    if (!student) return;
    const key = String(student.number);

    if (isScreenLocked) {
      if (isCollectionScope) {
        showToast('🔒 目前為檢視模式，如需登記繳交請點「老師解鎖」');
        return;
      }
      const prev = todayRecord.students?.[key] || { status: 'ontime' };
      if (prev.status === 'late') {
        if (!prev.time) {
          setStudentSelfLateTarget({ student, step: 'arrived' });
          return;
        }
        showToast(`⏰ ${student.number}號 ${student.name} 已登記遲到（${prev.time} 到校），如需修改請找老師解鎖`);
        return;
      }
      if (prev.status === 'leave' || prev.status === 'truant') {
        const label = prev.status === 'truant' ? '曠課' : getLeaveLabel(prev);
        showToast(`${prev.status === 'truant' ? '🚨' : '🏥'} ${student.number}號 ${student.name} 目前為${label}狀態，如需更改請找老師`);
        return;
      }
      setStudentSelfLateTarget({ student, step: 'late' });
      return;
    }

    if (mode === 'collect') {
      if (!activeCollection) {
        showToast('📋 請先在上方新增或選擇一個收件項目');
        return;
      }
      pushUndo(`收件(${activeCollection.title})：${student.number}號 ${student.name}`);
      const prevSubmitted = ensureArray(activeCollection.submitted).map(String);
      const exists = prevSubmitted.includes(key);
      const nextSubmitted = exists ? prevSubmitted.filter(n => n !== key) : [...prevSubmitted, key];
      const nextCollections = collections.map(c =>
        c.id === activeCollection.id ? { ...c, submitted: nextSubmitted } : c
      );
      onUpdateAttendance({ ...attendanceData, collections: nextCollections });
      triggerPop(key, exists ? '⏳ 改回未交' : '✅ 已收件！', exists ? 'amber' : 'emerald');
      return;
    }

    const currentDayStudents = { ...(todayRecord.students || {}) };
    const prev = currentDayStudents[key] || { status: 'ontime', contactBookSubmitted: false };
    const next = { ...prev, time: prev.time || '' };

    if (mode === 'late') {
      if (prev.status === 'late') {
        setLateFollowUpTarget({ student, customTime: prev.time || timeHM, leaveAllDay: true, leaveStartPeriod: 1, leaveEndPeriod: 8 });
        return;
      } else {
        pushUndo(`登記遲到：${student.number}號 ${student.name}`);
        next.status = 'late';
        next.leaveType = '';
        next.time = '';
        triggerPop(key, '⏳ 登記遲到(未到校)', 'rose');
      }
    } else if (mode === 'leave') {
      if (prev.status === 'leave') {
        pushUndo(`取消請假：${student.number}號 ${student.name}`);
        next.status = 'ontime';
        next.leaveType = '';
        next.leaveAllDay = true;
        next.leaveStartPeriod = 1;
        next.leaveEndPeriod = 8;
        next.time = '';
        triggerPop(key, '✨ 取消請假', 'emerald');
      } else {
        setLeaveTypeTarget({ student, leaveAllDay: true, leaveStartPeriod: 1, leaveEndPeriod: 8 });
        return;
      }
    } else if (mode === 'truant') {
      if (prev.status === 'truant') {
        pushUndo(`取消曠課：${student.number}號 ${student.name}`);
        next.status = 'ontime';
        next.leaveType = '';
        next.time = '';
        triggerPop(key, '✨ 取消曠課', 'emerald');
      } else {
        pushUndo(`登記曠課：${student.number}號 ${student.name}`);
        next.status = 'truant';
        next.leaveType = '';
        next.time = '';
        triggerPop(key, '🚨 曠課(未告知)', 'truant');
      }
    } else if (mode === 'contact') {
      if (todayRecord.noContactBook) {
        showToast('今天已設定「不用繳聯絡簿」喔！');
        return;
      }
      pushUndo(`聯絡簿點名：${student.number}號 ${student.name}`);
      const nowSubmitted = !prev.contactBookSubmitted;
      next.contactBookSubmitted = nowSubmitted;
      next.contactBookMissing = !nowSubmitted;
      triggerPop(key, nowSubmitted ? '📓 聯絡簿已交！' : '⏳ 改回未交', nowSubmitted ? 'emerald' : 'amber');
    }

    currentDayStudents[key] = next;
    onUpdateAttendance({
      ...attendanceData,
      records: { ...records, [selectedDate]: { ...todayRecord, students: currentDayStudents } }
    });
  };

  const handleSettleDay = () => {
    if (isScreenLocked) return;
    if (todayRecord.settled) {
      showToast('這一天已經結算過囉！如需重算請點「解除結算」。');
      return;
    }
    const preSettleStats = JSON.parse(JSON.stringify(stats));
    const newStats = { ...stats };
    const dayStudents = todayRecord.students || {};

    students.forEach(stu => {
      const key = String(stu.number);
      const rec = dayStudents[key] || { status: 'ontime' };
      const st = getStat(key);

      if (rec.status === 'leave') {
        newStats[key] = st;
      } else if (rec.status === 'truant') {
        st.streak = 0;
        newStats[key] = st;
      } else if (rec.status === 'late') {
        st.streak = 0;
        st.accumulatedLate += 1;
        newStats[key] = st;
      } else {
        st.streak += 1;
        if (st.streak >= 3) {
          st.streak = 0;
          st.shields += 1;
        }
        newStats[key] = st;
      }
    });

    onUpdateAttendance({
      ...attendanceData,
      records: {
        ...records,
        [selectedDate]: { ...todayRecord, settled: true, preSettleStats }
      },
      stats: newStats
    });
    showToast(`✨ 已結算 ${selectedDate}！其餘未點名同學皆記為準時。`);
  };

  const handleUndoSettle = () => {
    if (isScreenLocked) return;
    openConfirm(`確定要解除【${selectedDate}】的結算並還原結算前的累積狀態嗎？`, () => {
      const restoredStats = todayRecord.preSettleStats ? todayRecord.preSettleStats : stats;
      const nextDayRec = { ...todayRecord, settled: false };
      delete nextDayRec.preSettleStats;
      onUpdateAttendance({
        ...attendanceData,
        records: { ...records, [selectedDate]: nextDayRec },
        stats: restoredStats
      });
      showToast(`↩️ 已解除 ${selectedDate} 結算`);
    });
  };

  const handleDirectUseShield = (student) => {
    if (!student || isScreenLocked) return;
    const key = String(student.number);
    const st = getStat(key);
    if (st.shields <= 0) {
      showToast(`⚠️ ${student.number}號 ${student.name} 目前沒有 🛡️ 盾牌喔！`);
      return;
    }
    const nextShields = st.shields - 1;
    const prevRec = todayRecord.students?.[key] || { status: 'ontime', time: '', contactBookSubmitted: false };
    const nextUsedCount = (Number(prevRec.usedShields) || 0) + 1;
    onUpdateAttendance({
      ...attendanceData,
      records: {
        ...records,
        [selectedDate]: {
          ...todayRecord,
          students: { ...(todayRecord.students || {}), [key]: { ...prevRec, usedShields: nextUsedCount } }
        }
      },
      stats: { ...stats, [key]: { ...st, shields: nextShields } }
    });
    triggerPop(key, '🛡️ 已用 1 張盾牌！', 'indigo');
    showToast(`🛡️ 已登記 ${student.number}號 ${student.name} 使用掉 1 張盾牌（剩餘 ${nextShields} 張）`);
  };

  const handleUndoDirectUseShield = (student) => {
    if (!student || isScreenLocked) return;
    const key = String(student.number);
    const st = getStat(key);
    const prevRec = todayRecord.students?.[key] || { status: 'ontime', time: '', contactBookSubmitted: false };
    const prevUsed = Number(prevRec.usedShields) || 0;
    if (prevUsed <= 0) return;
    const nextShields = st.shields + 1;
    const nextUsedCount = prevUsed - 1;
    onUpdateAttendance({
      ...attendanceData,
      records: {
        ...records,
        [selectedDate]: {
          ...todayRecord,
          students: { ...(todayRecord.students || {}), [key]: { ...prevRec, usedShields: nextUsedCount } }
        }
      },
      stats: { ...stats, [key]: { ...st, shields: nextShields } }
    });
    triggerPop(key, '↩️ 已退回 1 張盾牌', 'amber');
    showToast(`↩️ 已退回 ${student.number}號 ${student.name} 的 1 張盾牌（目前 ${nextShields} 張）`);
  };

  const handleSaveEdit = (e) => {
    e.preventDefault();
    if (!editingStudent || isScreenLocked) return;
    const { key, status, leaveType, leaveAllDay, leaveStartPeriod, leaveEndPeriod, time, contactBookSubmitted, accumulatedLate, streak, shields } = editingStudent;
    const isAllDay = leaveAllDay !== false;
    const startP = Math.min(Number(leaveStartPeriod) || 1, Number(leaveEndPeriod) || 8);
    const endP = Math.max(Number(leaveStartPeriod) || 1, Number(leaveEndPeriod) || 8);
    onUpdateAttendance({
      ...attendanceData,
      records: {
        ...records,
        [selectedDate]: {
          ...todayRecord,
          students: {
            ...(todayRecord.students || {}),
            [key]: {
              status,
              leaveType: status === 'leave' ? (leaveType || '事假') : '',
              leaveAllDay: status === 'leave' ? isAllDay : true,
              leaveStartPeriod: status === 'leave' && !isAllDay ? startP : 1,
              leaveEndPeriod: status === 'leave' && !isAllDay ? endP : 8,
              time: status === 'late' ? (time || '') : '',
              contactBookSubmitted,
              contactBookMissing: !contactBookSubmitted
            }
          }
        }
      },
      stats: {
        ...stats,
        [key]: {
          accumulatedLate: Math.max(0, Number(accumulatedLate) || 0),
          streak: Math.max(0, Math.min(2, Number(streak) || 0)),
          shields: Math.max(0, Number(shields) || 0)
        }
      }
    });
    setEditingStudent(null);
    showToast('✅ 已手動更新該生紀錄');
  };

  const handleUnlockSubmit = (e) => {
    e.preventDefault();
    if (verifyPassword && verifyPassword(unlockPwd.trim())) {
      setIsScreenLocked(false);
      setShowUnlockModal(false);
      setUnlockPwd('');
      setUnlockErr('');
      showToast('🔓 已解除大屏防誤觸鎖定');
    } else {
      setUnlockErr('導師密碼錯誤，無法解除鎖定');
    }
  };

  const handleExportCSV = () => {
    const headers = ['座號', '姓名', `${selectedDate}狀態`, '到校時間', '聯絡簿狀態', '本週遲到', '累計遲到', '連續準時天數', '榮譽盾牌'];
    const rows = students.map(s => {
      const key = String(s.number);
      const rec = todayRecord.students?.[key] || { status: 'ontime', time: '', contactBookSubmitted: false };
      const st = getStat(key);
      const contactLabel = todayRecord.noContactBook ? '今日免收' : (rec.status === 'leave' || rec.status === 'truant') ? '缺席' : rec.contactBookSubmitted ? '已繳交' : '未繳交';
      const statusText = rec.status === 'late' ? '遲到' : rec.status === 'leave' ? getLeaveLabel(rec) : rec.status === 'truant' ? '曠課(未告知)' : '準時';
      return [s.number, s.name, statusText, rec.time || '', contactLabel, weeklyLateMap[key] || 0, st.accumulatedLate, st.streak, st.shields];
    });
    downloadCSV(`${classTitle}_早自習點名_${selectedDate}.csv`, headers, rows);
    showToast('📥 已匯出點名統計 CSV');
  };

  const reportLists = useMemo(() => {
    const sick = [];
    const personal = [];
    const official = [];
    const absent = [];
    students.forEach(s => {
      const rec = todayRecord.students?.[String(s.number)];
      if (!rec) return;
      if (rec.status === 'leave') {
        if (rec.leaveType === '病假') sick.push(s.number);
        else if (rec.leaveType === '公假') official.push(s.number);
        else personal.push(s.number);
      } else if (rec.status === 'truant') {
        absent.push(s.number);
      }
    });
    return { sick, personal, official, absent };
  }, [students, todayRecord]);

  const lateNotArrivedList = useMemo(() => {
    return students.filter(s => {
      const rec = todayRecord.students?.[String(s.number)];
      return rec?.status === 'late' && !rec?.time;
    });
  }, [students, todayRecord]);

  const handleSubmitSpeedReport = () => {
    if (reportStatus === 'sending') return;
    setSpeedReportLateAsAbsent(lateNotArrivedList.map(s => s.number));
    setNotifyLineOnSpeedReport(Boolean(lineConfig?.gasUrl));
    setShowSpeedReportModal(true);
  };

  const executeSubmitSpeedReport = async () => {
    if (reportStatus === 'sending') return;
    const numMatch = String(classTitle || '').match(/\d+/);
    const cleanClassCode = numMatch ? numMatch[0] : (String(classTitle || '').replace(/班$/, '').trim() || '803');
    const finalAbsentList = Array.from(
      new Set([...reportLists.absent, ...speedReportLateAsAbsent])
    ).sort((a, b) => Number(a) - Number(b));

    setShowSpeedReportModal(false);
    setReportStatus('sending');
    try {
      const formData = new URLSearchParams();
      formData.append('entry.1852037280', cleanClassCode);
      const appendSeats = (type, seatsArr) => {
        seatsArr.forEach(seat => {
          const num = parseInt(seat, 10);
          if (Number.isNaN(num) || num < 1 || num > 39) return;
          const fieldId = REPORT_FIELD_MAP[type]?.[Math.floor(num / 10)];
          if (fieldId) formData.append(fieldId, String(num % 10));
        });
      };
      appendSeats('sick', reportLists.sick);
      appendSeats('personal', reportLists.personal);
      appendSeats('official', reportLists.official);
      appendSeats('absent', finalAbsentList);

      await fetch(REPORT_FORM_URL, { method: 'POST', mode: 'no-cors', body: formData });
      setReportStatus('done');
      handleMarkDailyTaskDone('quickReport', selectedDate);

      if (notifyLineOnSpeedReport && lineConfig?.gasUrl && lateNotArrivedList.length > 0) {
        await sendLineNotifications(
          lateNotArrivedList.map(s => ({
            type: 'not_arrived',
            studentNumber: s.number,
            studentName: s.name,
            parentLineId: s.parentLineId || '',
            time: timeHM
          })),
          true
        );
        showToast(`✅ 已送出 ${cleanClassCode} 班速報表，並透過 LINE 通知 ${lateNotArrivedList.length} 位未到校家長！`);
      } else {
        showToast(`✅ 已成功送出 ${cleanClassCode} 班今日速報表！`);
      }
      setTimeout(() => setReportStatus('idle'), 4000);
    } catch (err) {
      console.error('速報表送出失敗：', err);
      setReportStatus('error');
      showToast('❌ 速報表送出失敗，請檢查網路後重試');
      setTimeout(() => setReportStatus('idle'), 4000);
    }
  };

  const displaySeats = useMemo(() => {
    const list = seats.map((val, idx) => ({
      idx,
      isBlocked: blockedSeats.includes(idx),
      student: val !== null ? studentMap[String(val)] : null
    }));
    return isTeacherView ? [...list].reverse() : list;
  }, [seats, blockedSeats, studentMap, isTeacherView]);

  const seatedSet = new Set(seats.filter(v => v !== null).map(String));
  const unseatedStudents = students.filter(s => !seatedSet.has(String(s.number)));

  const dayValues = Object.values(todayRecord.students || {});
  const todayLateCount = dayValues.filter(x => x.status === 'late').length;
  const todayLeaveCount = dayValues.filter(x => x.status === 'leave').length;
  const todayTruantCount = dayValues.filter(x => x.status === 'truant').length;

  const todayLateList = useMemo(() => {
    return students
      .map(s => ({ student: s, rec: todayRecord.students?.[String(s.number)] }))
      .filter(item => item.rec?.status === 'late');
  }, [students, todayRecord]);

  const todayAbsentList = useMemo(() => {
    return students
      .map(s => {
        const rec = todayRecord.students?.[String(s.number)];
        return { student: s, status: rec?.status, leaveType: rec?.leaveType || '', rec };
      })
      .filter(item => item.status === 'leave' || item.status === 'truant');
  }, [students, todayRecord]);

  const todayUnsubmittedContactList = useMemo(() => {
    if (todayRecord.noContactBook) return [];
    return students.filter(s => {
      const rec = todayRecord.students?.[String(s.number)];
      return rec?.status !== 'leave' && rec?.status !== 'truant' && !rec?.contactBookSubmitted;
    });
  }, [students, todayRecord]);

  const shieldHoldersList = useMemo(() => {
    return students
      .map(s => {
        const key = String(s.number);
        const shields = Number(stats[key]?.shields) || 0;
        const usedToday = Number(todayRecord.students?.[key]?.usedShields) || 0;
        return { student: s, shields, usedToday };
      })
      .filter(item => item.shields > 0 || item.usedToday > 0)
      .sort((a, b) => Number(a.student.number) - Number(b.student.number));
  }, [students, stats, todayRecord]);

  const todayContactUnsubmittedCount = todayUnsubmittedContactList.length;

  // 整合「通訊錄內填寫的 LINE ID」與「從 GAS 試算表同步回來的已綁定座號」
  const boundParentStats = useMemo(() => {
    const gasSet = new Set(ensureArray(gasBoundInfo.numbers).map(Number));
    const boundStudents = students.filter(s => {
      const hasLocal = Boolean((s.parentLineId || '').trim());
      const hasGas = gasSet.has(Number(s.number));
      return hasLocal || hasGas;
    });
    const unboundStudents = students.filter(s => {
      const hasLocal = Boolean((s.parentLineId || '').trim());
      const hasGas = gasSet.has(Number(s.number));
      return !(hasLocal || hasGas);
    });
    return {
      boundStudents,
      unboundStudents,
      gasSet,
      localCount: students.filter(s => Boolean((s.parentLineId || '').trim())).length,
      gasCount: gasSet.size,
      hasAnyBindingInfo: boundStudents.length > 0
    };
  }, [students, gasBoundInfo.numbers]);

  // 計算尚有缺交的收件項目數（供 LINE 通知彈窗分頁徽章顯示）
  const incompleteMissingItemCount = useMemo(() => {
    const incompleteCols = activeCollections.filter(col => {
      const subSet = new Set(ensureArray(col.submitted).map(String));
      return students.some(s => !subSet.has(String(s.number)));
    }).length;
    const hasContact = !todayRecord.noContactBook && todayUnsubmittedContactList.length > 0 ? 1 : 0;
    return incompleteCols + hasContact;
  }, [activeCollections, students, todayRecord.noContactBook, todayUnsubmittedContactList]);

  // 依勾選的收件項目（＋可選聯絡簿），計算每位缺交學生要合併成 1 則通知的所有缺交項目
  const missingByStudentList = useMemo(() => {
    const colIdSet = new Set(selectedMissingColIds);
    const pickedCols = activeCollections.filter(c => colIdSet.has(c.id));
    const list = [];

    students.forEach(student => {
      const key = String(student.number);
      const rec = todayRecord.students?.[key];
      const items = [];

      if (
        includeMissingContactInLine &&
        !todayRecord.noContactBook &&
        rec?.status !== 'leave' &&
        rec?.status !== 'truant' &&
        !rec?.contactBookSubmitted
      ) {
        items.push('今日聯絡簿');
      }

      pickedCols.forEach(col => {
        const subSet = new Set(ensureArray(col.submitted).map(String));
        if (!subSet.has(key)) items.push(col.title);
      });

      if (items.length > 0) {
        const hasLocal = Boolean((student.parentLineId || '').trim());
        const hasGas = boundParentStats.gasSet.has(Number(student.number));
        list.push({
          student,
          key,
          items,
          isBound: hasLocal || hasGas
        });
      }
    });

    return list.sort((a, b) => Number(a.student.number) - Number(b.student.number));
  }, [students, activeCollections, selectedMissingColIds, includeMissingContactInLine, todayRecord, boundParentStats.gasSet]);

  const selectedMissingEntries = useMemo(
    () => missingByStudentList.filter(entry => selectedMissingStudentNums.includes(entry.student.number)),
    [missingByStudentList, selectedMissingStudentNums]
  );

  // 依目前選中的項目計算預設要勾選的學生（若已取得任何綁定名單，預設只勾已綁定者）
  const computeDefaultSelectedMissingNums = (colIds, includeContact, overrideGasNums = null) => {
    const colIdSet = new Set(colIds);
    const pickedCols = activeCollections.filter(c => colIdSet.has(c.id));
    const effectiveGasSet = new Set(
      ensureArray(overrideGasNums !== null ? overrideGasNums : gasBoundInfo.numbers).map(Number)
    );
    const hasAnyBound = students.some(
      s => Boolean((s.parentLineId || '').trim()) || effectiveGasSet.has(Number(s.number))
    );
    const nums = [];

    students.forEach(s => {
      const key = String(s.number);
      const rec = todayRecord.students?.[key];
      let hasMissing = false;
      if (
        includeContact &&
        !todayRecord.noContactBook &&
        rec?.status !== 'leave' &&
        rec?.status !== 'truant' &&
        !rec?.contactBookSubmitted
      ) {
        hasMissing = true;
      }
      if (!hasMissing) {
        hasMissing = pickedCols.some(col => !new Set(ensureArray(col.submitted).map(String)).has(key));
      }
      const isBound = Boolean((s.parentLineId || '').trim()) || effectiveGasSet.has(Number(s.number));
      if (hasMissing && (!hasAnyBound || isBound)) {
        nums.push(s.number);
      }
    });
    return nums;
  };

  // 向本班 GAS Web App 查詢已綁定家長座號清單（doGet），並快取至本班 lineConfig
  const syncBoundParentsFromGas = async (silent = false) => {
    const gasUrl = (lineConfig?.gasUrl || '').trim();
    if (!gasUrl) {
      if (!silent) showToast('⚠️ 本班尚未設定 GAS 網址，請先到「本班設定」貼上網址');
      return null;
    }
    setGasBoundSyncing(true);
    setGasBoundError('');
    try {
      const sep = gasUrl.includes('?') ? '&' : '?';
      const url = `${gasUrl}${sep}action=getBoundList&classTitle=${encodeURIComponent(classTitle)}&_t=${Date.now()}`;
      const resp = await fetch(url, { method: 'GET', redirect: 'follow', cache: 'no-store' });
      const text = await resp.text();
      if (!text || text.trim().startsWith('<!DOCTYPE') || text.trim().startsWith('<html')) {
        const isMissingDoGet = /doGet/i.test(text);
        const msg = isMissingDoGet
          ? '您的 GAS 尚未加上 doGet 查詢函式（或尚未部署「新版本」），請補上後重新部署。'
          : 'GAS 回傳網頁而非 JSON，請確認部署權限為「所有人」，且已新增 doGet 查詢函式。';
        setGasBoundError(msg);
        if (!silent) showToast(`⚠️ ${msg}`);
        return null;
      }

      const data = JSON.parse(text);
      if (data && data.ok === false) {
        const msg = `GAS 回報錯誤：${data.error || '未知錯誤'}`;
        setGasBoundError(msg);
        if (!silent) showToast(`⚠️ ${msg}`);
        return null;
      }

      // 彈性相容多種回傳格式
      const rawArr = Array.isArray(data)
        ? data
        : Array.isArray(data?.boundNumbers)
        ? data.boundNumbers
        : Array.isArray(data?.boundSeats)
        ? data.boundSeats
        : Array.isArray(data?.boundList)
        ? data.boundList
        : Array.isArray(data?.boundStudents)
        ? data.boundStudents
        : Array.isArray(data?.students)
        ? data.students
        : Array.isArray(data?.data)
        ? data.data
        : null;

      if (!rawArr) {
        const msg = 'GAS 有回應 JSON，但缺少 boundNumbers / boundList 陣列，請照指南更新 doGet 回傳格式。';
        setGasBoundError(msg);
        if (!silent) showToast(`⚠️ ${msg}`);
        return null;
      }

      const countsMap = {};
      const numSet = new Set();
      rawArr.forEach(item => {
        if (item === null || item === undefined || item === '') return;
        if (typeof item === 'object') {
          const n = extractNum(item.studentNumber ?? item.seatNumber ?? item.number ?? item.seat ?? item.座號);
          if (n !== null && n > 0) {
            numSet.add(n);
            const c = Number(item.count ?? item.parentCount ?? 1);
            countsMap[String(n)] = Number.isNaN(c) || c < 1 ? (countsMap[String(n)] || 0) + 1 : c;
          }
        } else {
          const m = String(item).match(/\d+/);
          const n = m ? Number(m[0]) : null;
          if (n !== null && n > 0) {
            numSet.add(n);
            countsMap[String(n)] = (countsMap[String(n)] || 0) + 1;
          }
        }
      });

      const mergedCounts =
        data?.boundCounts && typeof data.boundCounts === 'object' ? data.boundCounts : countsMap;
      const sortedNums = Array.from(numSet).sort((a, b) => a - b);
      const t = new Date();
      const syncedAt = `${String(t.getMonth() + 1).padStart(2, '0')}/${String(t.getDate()).padStart(2, '0')} ${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`;

      setGasBoundInfo({ numbers: sortedNums, counts: mergedCounts, syncedAt });
      if (onUpdateLineConfig) {
        onUpdateLineConfig({
          ...(lineConfig || {}),
          gasUrl,
          boundNumbers: sortedNums,
          boundCounts: mergedCounts,
          boundSyncedAt: syncedAt
        });
      }
      if (sortedNums.length > 0 && (selectedMissingColIds.length > 0 || includeMissingContactInLine)) {
        setSelectedMissingStudentNums(
          computeDefaultSelectedMissingNums(selectedMissingColIds, includeMissingContactInLine, sortedNums)
        );
      }
      if (!silent) {
        showToast(`✅ 已從 GAS 同步 ${sortedNums.length} 位已綁定學生名單！`);
      }
      return sortedNums;
    } catch (err) {
      console.warn('GAS getBoundList error:', err);
      const msg = `讀取 GAS 綁定名單失敗（${err?.message || '網路或 CORS 錯誤'}），請確認已部署 doGet 並設為「所有人」。`;
      setGasBoundError(msg);
      if (!silent) showToast(`⚠️ ${msg}`);
      return null;
    } finally {
      setGasBoundSyncing(false);
    }
  };

  // 開啟「缺交催交」分頁時，自動靜默從 GAS 同步一次已綁定名單
  useEffect(() => {
    if (showLineModal && lineModalTab === 'missing' && (lineConfig?.gasUrl || '').trim()) {
      syncBoundParentsFromGas(true);
    }
  }, [showLineModal, lineModalTab]);

  // 開啟「缺交催交」分頁：可指定單一項目、聯絡簿（'CONTACT'），或不指定（自動全選合併）
  const openLineMissingModal = (preset = 'ALL') => {
    let nextColIds = [];
    let nextIncludeContact = false;

    if (preset === 'CONTACT') {
      nextIncludeContact = true;
    } else if (preset === 'ALL') {
      nextColIds = activeCollections.map(c => c.id);
      nextIncludeContact = !todayRecord.noContactBook && todayUnsubmittedContactList.length > 0;
    } else if (preset) {
      nextColIds = [preset];
    }

    setSelectedMissingColIds(nextColIds);
    setIncludeMissingContactInLine(nextIncludeContact);
    setSelectedMissingStudentNums(computeDefaultSelectedMissingNums(nextColIds, nextIncludeContact));
    setLineModalTab('missing');
    setShowLineModal(true);
  };

  const handleToggleMissingCol = (colId) => {
    const nextCols = selectedMissingColIds.includes(colId)
      ? selectedMissingColIds.filter(id => id !== colId)
      : [...selectedMissingColIds, colId];
    setSelectedMissingColIds(nextCols);
    setSelectedMissingStudentNums(computeDefaultSelectedMissingNums(nextCols, includeMissingContactInLine));
  };

  const handleToggleMissingContact = () => {
    const nextContact = !includeMissingContactInLine;
    setIncludeMissingContactInLine(nextContact);
    setSelectedMissingStudentNums(computeDefaultSelectedMissingNums(selectedMissingColIds, nextContact));
  };

  const buildMissingLineMessage = (student, items) => {
    const itemLines = items.map(t => `・${t}`).join('\n');
    const footer = customMissingFooter.trim();
    return [
      `【${classTitle} ${selectedDate} 缺交提醒】`,
      `${student.number}號 ${student.name} 的爸爸/媽媽您好：`,
      `今日尚有以下項目未繳交：`,
      itemLines,
      footer
    ].filter(Boolean).join('\n');
  };

  const handleCopyMissingSummaryText = async () => {
    if (selectedMissingEntries.length === 0) {
      showToast('⚠️ 請先勾選至少 1 位要提醒的缺交學生');
      return;
    }
    const text = selectedMissingEntries
      .map(({ student, items }) => buildMissingLineMessage(student, items))
      .join('\n\n──────────\n\n');
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(text);
      showToast(`📋 已複製 ${selectedMissingEntries.length} 位學生的合併催交文案！`);
    } catch (_) {
      showToast('⚠️ 複製失敗，請手動選取文字');
    }
  };

  const eligibleDrawPool = useMemo(() => {
    const historySet = new Set(drawnHistory.map(String));
    return students.filter(s => {
      const key = String(s.number);
      if (drawGender !== 'all' && s.gender !== drawGender) return false;
      if (drawExcludeAbsent) {
        const st = todayRecord.students?.[key]?.status;
        if (st === 'leave' || st === 'truant') return false;
      }
      if (drawNoRepeat && historySet.has(key)) return false;
      return true;
    });
  }, [students, drawGender, drawExcludeAbsent, drawNoRepeat, drawnHistory, todayRecord]);

  const pickRandomSubset = (pool, count) => {
    const arr = [...pool];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr.slice(0, count);
  };

  const handleStartLuckyDraw = () => {
    if (isDrawing) return;
    if (eligibleDrawPool.length === 0) {
      showToast('⚠️ 目前沒有符合條件的候選學生，請放寬條件或重置已抽名單！');
      return;
    }
    const targetCount = Math.min(Math.max(1, Number(drawCount) || 1), eligibleDrawPool.length);
    setDrawCount(targetCount);
    setIsDrawing(true);
    setDrawWinners([]);

    let step = 0;
    const totalSteps = 18;
    const runStep = () => {
      step += 1;
      const preview = pickRandomSubset(eligibleDrawPool, targetCount);
      setRollingPreview(preview);

      if (step < totalSteps) {
        const delay = step < 10 ? 60 : step < 15 ? 115 : 185;
        drawTimerRef.current = setTimeout(runStep, delay);
      } else {
        const finalWinners = pickRandomSubset(eligibleDrawPool, targetCount);
        setRollingPreview([]);
        setDrawWinners(finalWinners);
        setIsDrawing(false);
        if (drawNoRepeat) {
          setDrawnHistory(prev => Array.from(new Set([...prev, ...finalWinners.map(w => w.number)])));
        }
        finalWinners.forEach(w => triggerPop(String(w.number), '🎯 幸運中籤！', 'indigo'));
      }
    };
    runStep();
  };

  const handleQuickSubmitContact = (student) => {
    if (isScreenLocked || todayRecord.noContactBook) return;
    pushUndo(`聯絡簿已交：${student.number}號 ${student.name}`);
    const key = String(student.number);
    const prev = todayRecord.students?.[key] || { status: 'ontime', time: '' };
    onUpdateAttendance({
      ...attendanceData,
      records: {
        ...records,
        [selectedDate]: {
          ...todayRecord,
          students: {
            ...(todayRecord.students || {}),
            [key]: { ...prev, contactBookSubmitted: true, contactBookMissing: false }
          }
        }
      }
    });
    triggerPop(key, '📓 聯絡簿已交！', 'emerald');
  };

  const handleQuickSubmitCollection = (colId, student) => {
    if (isScreenLocked || !student) return;
    const targetCol = collections.find(c => c.id === colId);
    pushUndo(`收件(${targetCol?.title || '項目'})：${student.number}號 ${student.name}`);
    const key = String(student.number);
    const nextCollections = collections.map(c => {
      if (c.id !== colId) return c;
      const list = ensureArray(c.submitted).map(String);
      if (list.includes(key)) return c;
      return { ...c, submitted: [...list, key] };
    });
    onUpdateAttendance({ ...attendanceData, collections: nextCollections });
    triggerPop(key, '✅ 已收件！', 'emerald');
    showToast(`✅ 已登記 ${student.number}號 ${student.name} 繳交`);
  };

  const handleQuickArchiveCollection = (col) => {
    if (isScreenLocked || !col) return;
    openConfirm(`將收件項目「${col.title}」歸檔隱藏嗎？`, () => {
      pushUndo(`歸檔收件項目：${col.title}`);
      const nextCollections = collections.map(c =>
        c.id === col.id ? { ...c, archived: true } : c
      );
      onUpdateAttendance({ ...attendanceData, collections: nextCollections });
      showToast(`✅ 已歸檔「${col.title}」`);
    });
  };

  const renderCard = (student, keyId) => {
    const key = String(student.number);
    const rec = todayRecord.students?.[key] || { status: 'ontime', time: '', contactBookSubmitted: false };
    const st = getStat(key);
    const weekLate = weeklyLateMap[key] || 0;
    const pop = popEffects[key];
    const isCollected = activeCollection ? ensureArray(activeCollection.submitted).map(String).includes(key) : false;
    const isDrawnWinner = drawWinners.some(w => String(w.number) === key);
    const matchedBroadcasts = studentBroadcastMap[key] || [];
    const hasBroadcast = matchedBroadcasts.length > 0;
    const isLate = rec.status === 'late';
    const isLeave = rec.status === 'leave';
    const isTruant = rec.status === 'truant';

    // 統一配色（保留男女同色與無 3 天橘框警示；改用柔和莫蘭迪實色底＋陰影，避免純白底在米色背景上顯得單薄透空）
    const cardBg =
      isDrawnWinner
        ? 'bg-[#ECEFF1] border-[#5C7488] ring-4 ring-[#5C7488]/45 shadow-md scale-[1.02]'
        : hasBroadcast
        ? 'bg-[#FFF8E1] border-[#E0A83B] ring-4 ring-[#F5C55B]/60 shadow-md'
        : isTruant
        ? 'bg-[#5C3A21] border-[#3B2314] shadow-sm hover:shadow-md'
        : isLeave
        ? 'bg-[#E5E7EB] border-[#6B7280] shadow-sm hover:shadow-md'
        : isLate
        ? 'bg-[#F4E3E4] border-[#A8585E] ring-2 ring-[#A8585E]/25 shadow-sm hover:border-[#8F474D] hover:shadow-md'
        : 'bg-[#D2DFEA] border-[#6D8294] shadow-sm hover:border-[#4F6578] hover:shadow-md';

    const numBadgeStyle =
      isTruant
        ? 'bg-[#3B2314] text-[#FFFFFF]'
        : isLeave
        ? 'bg-[#6B7280] text-[#FFFFFF]'
        : isLate
        ? 'bg-[#A8585E] text-[#FFFFFF]'
        : 'bg-[#5C7488] text-[#FFFFFF]';

    const nameTextStyle =
      isTruant
        ? 'text-[#FFFFFF]'
        : isLeave
        ? 'text-[#374151]'
        : isLate
        ? 'text-[#5E2F33]'
        : 'text-[#243442]';

    const popColor =
      pop?.tone === 'rose' ? 'bg-[#A8585E] text-[#FFFFFF]' :
      pop?.tone === 'truant' ? 'bg-[#5C3A21] text-[#FFFFFF]' :
      pop?.tone === 'amber' ? 'bg-[#DBD2C9] text-[#5C4E42] border border-[#BEBEBE]' :
      pop?.tone === 'violet' ? 'bg-[#6B7280] text-[#FFFFFF]' :
      pop?.tone === 'indigo' ? 'bg-[#5C7488] text-[#FFFFFF]' :
      'bg-[#738A75] text-[#FFFFFF]';

    // 「作業與收件」分頁專用座位卡：移除男女分色，未交統一使用溫和莫蘭迪紅 #A8585E
    if (isCollectionScope) {
      const isAbsent = isLeave || isTruant;
      const isContactDone = !todayRecord.noContactBook && !isAbsent && !!rec.contactBookSubmitted;
      const isContactMissing = !todayRecord.noContactBook && !isAbsent && !rec.contactBookSubmitted;

      const collectCardBg =
        mode === 'collect'
          ? (!activeCollection
              ? 'bg-[#FFFFFF] border-[#99A8B5]'
              : isCollected
              ? 'bg-[#DCE5EC] border-[#5C7488] shadow-sm'
              : 'bg-[#F7EDED] border-[#A8585E] hover:border-[#8F474D]')
          : (todayRecord.noContactBook
              ? 'bg-[#FFFFFF] border-[#C6CFC7]'
              : isTruant
              ? 'bg-[#5C3A21] border-[#3B2314]'
              : isLeave
              ? 'bg-[#E5E7EB] border-[#6B7280]'
              : isContactDone
              ? 'bg-[#DCE7DC] border-[#738A75] shadow-sm'
              : 'bg-[#F7EDED] border-[#A8585E] hover:border-[#8F474D]');

      const collectNumBadgeStyle =
        mode === 'collect'
          ? (!activeCollection || isCollected
              ? 'bg-[#5C7488] text-[#FFFFFF]'
              : 'bg-[#A8585E] text-[#FFFFFF]')
          : (todayRecord.noContactBook
              ? 'bg-[#738A75] text-[#FFFFFF]'
              : isTruant
              ? 'bg-[#3B2314] text-[#FFFFFF]'
              : isLeave
              ? 'bg-[#6B7280] text-[#FFFFFF]'
              : isContactDone
              ? 'bg-[#738A75] text-[#FFFFFF]'
              : 'bg-[#A8585E] text-[#FFFFFF]');

      const collectNameStyle =
        mode === 'contact' && isTruant
          ? 'text-[#FFFFFF]'
          : mode === 'contact' && isLeave
          ? 'text-[#374151]'
          : (mode === 'collect' && activeCollection && !isCollected) || (mode === 'contact' && isContactMissing)
          ? 'text-[#5E2F33]'
          : 'text-[#2D3D4A]';

      return (
        <div
          key={keyId}
          onClick={() => handleSeatClick(student)}
          className={`relative p-2.5 rounded-2xl border-2 transition-all duration-150 select-none flex flex-col justify-between min-h-[104px] cursor-pointer active:scale-95 ${collectCardBg}`}
        >
          {pop && (
            <div className={`pointer-events-none absolute -top-3 left-1/2 -translate-x-1/2 z-20 px-2.5 py-0.5 rounded-full text-[11px] font-black shadow-lg whitespace-nowrap animate-bounce ${popColor}`}>
              {pop.text}
            </div>
          )}

          <div className="flex items-center gap-1.5">
            <span className={`px-1.5 py-0.5 text-[11px] font-black rounded-md shrink-0 leading-none ${collectNumBadgeStyle}`}>
              {student.number}
            </span>
            <span className={`font-black text-xs sm:text-sm truncate ${collectNameStyle}`}>
              {student.name}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1 mt-2">
            {isLeave && (
              <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-black leading-none bg-[#6B7280] text-[#FFFFFF]">
                🏥 {getLeaveLabel(rec)}
              </span>
            )}
            {isTruant && (
              <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-black leading-none bg-[#3B2314] text-[#FFFFFF]">
                🚨 曠課
              </span>
            )}
            {mode === 'contact' && (
              todayRecord.noContactBook ? (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-black leading-none bg-[#FFFFFF] text-[#5B656E] border border-[#C6CFC7]">
                  🌿 免收
                </span>
              ) : isContactDone ? (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-black leading-none bg-[#738A75] text-[#FFFFFF]">
                  📓 已交
                </span>
              ) : isContactMissing ? (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-black leading-none bg-[#A8585E] text-[#FFFFFF]">
                  📓 未交
                </span>
              ) : null
            )}
            {mode === 'collect' && activeCollection && (
              isCollected ? (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-black leading-none bg-[#5C7488] text-[#FFFFFF]">
                  ✅ 已收件
                </span>
              ) : (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-black leading-none bg-[#A8585E] text-[#FFFFFF]">
                  ⏳ 未交
                </span>
              )
            )}
            {mode === 'collect' && !activeCollection && (
              <span className="text-[10px] font-bold text-slate-400">尚未選取收件項目</span>
            )}
          </div>
        </div>
      );
    }

    return (
      <div
        key={keyId}
        onClick={() => handleSeatClick(student)}
        className={`relative p-2 rounded-2xl border-2 transition-all duration-150 select-none flex flex-col justify-between min-h-[112px] cursor-pointer active:scale-95 ${cardBg}`}
      >
        {pop && (
          <div className={`pointer-events-none absolute -top-3 left-1/2 -translate-x-1/2 z-20 px-2.5 py-0.5 rounded-full text-[11px] font-black shadow-lg whitespace-nowrap animate-bounce ${popColor}`}>
            {pop.text}
          </div>
        )}

        {!isScreenLocked && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              setEditingStudent({
                key, name: student.name, status: rec.status, leaveType: rec.leaveType || '事假',
                leaveAllDay: rec.leaveAllDay !== false,
                leaveStartPeriod: rec.leaveStartPeriod || 1,
                leaveEndPeriod: rec.leaveEndPeriod || 8,
                time: rec.time || '',
                contactBookSubmitted: !!rec.contactBookSubmitted, ...st
              });
            }}
            title="手動微調"
            className={`absolute top-1 right-1 p-0.5 rounded-md transition ${
              isTruant
                ? 'text-white/75 hover:text-[#FFFFFF] hover:bg-white/15'
                : 'text-[#7A848D]/70 hover:text-[#3F454A] hover:bg-[#FFFFFF]/80'
            }`}
          >
            <Edit3 className="w-3 h-3" />
          </button>
        )}

        <div className={isScreenLocked ? '' : 'pr-4'}>
          <div className="flex items-center gap-1">
            <span className={`px-1.5 py-0.5 text-[11px] font-black rounded-md shrink-0 leading-none ${numBadgeStyle}`}>
              {student.number}
            </span>
            <span className={`font-black text-xs sm:text-sm truncate ${nameTextStyle}`}>
              {student.name}
            </span>
          </div>

          <div className="flex flex-wrap gap-1 mt-1">
            {hasBroadcast && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setBroadcastDetailModal({ student, items: matchedBroadcasts });
                }}
                title="點擊查看無聲廣播內容"
                className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-black leading-none bg-[#D99B26] hover:bg-[#B8801A] text-[#FFFFFF] shadow-sm animate-pulse"
              >
                💡 廣播點名
              </button>
            )}
            {isDrawnWinner && (
              <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-black leading-none bg-[#5C7488] text-[#FFFFFF] animate-pulse">
                🎯 中籤
              </span>
            )}
            {isLate && (
              <span className={`inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-black leading-none text-[#FFFFFF] ${rec.time ? 'bg-[#5C7488]' : 'bg-[#A8585E]'}`}>
                {rec.time ? `⏰ ${rec.time}到` : '⏳ 遲到(未到)'}
              </span>
            )}
            {isLeave && (
              <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-black leading-none bg-[#6B7280] text-[#FFFFFF]">
                🏥 {getLeaveLabel(rec)}
              </span>
            )}
            {isTruant && (
              <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-black leading-none bg-[#3B2314] text-[#FFFFFF]">
                🚨 曠課
              </span>
            )}
          </div>
        </div>

        <div className={`mt-1.5 pt-1 border-t space-y-1 ${isTruant ? 'border-white/25' : 'border-black/10'}`}>
          <div className="grid grid-cols-5 gap-0.5">
            {weekdaysMonToFri.map((d, idx) => {
              const dayObj = records[d];
              const stuInfo = dayObj?.students?.[key];
              const hasDayActivity = Boolean(
                dayObj && (dayObj.settled || Object.keys(dayObj.students || {}).length > 0 || d === selectedDate)
              );
              let dayStatus = 'none';
              if (stuInfo?.status === 'late') dayStatus = 'late';
              else if (stuInfo?.status === 'truant') dayStatus = 'truant';
              else if (stuInfo?.status === 'leave') dayStatus = 'leave';
              else if (hasDayActivity) dayStatus = 'ontime';

              const pillStyle =
                dayStatus === 'late'
                  ? 'bg-[#A8585E] text-[#FFFFFF]'
                  : dayStatus === 'truant'
                  ? 'bg-[#3B2314] text-[#FFFFFF]'
                  : dayStatus === 'leave'
                  ? 'bg-[#6B7280] text-[#FFFFFF]'
                  : dayStatus === 'ontime'
                  ? 'bg-[#738A75] text-[#FFFFFF]'
                  : isTruant
                  ? 'bg-white/15 text-white/75 border border-white/20'
                  : 'bg-[#FFFFFF] text-[#8D969E] border border-black/10';

              const isCurrentSelected = d === selectedDate;
              const shortDate = d.slice(5).replace('-', '/');
              const statusDesc =
                dayStatus === 'late'
                  ? `遲到${stuInfo?.time ? ` (${stuInfo.time}到)` : ' (未登記到校)'}`
                  : dayStatus === 'truant'
                  ? '曠課(未告知)'
                  : dayStatus === 'leave'
                  ? getLeaveLabel(stuInfo)
                  : dayStatus === 'ontime'
                  ? '準時'
                  : '尚未點名';

              return (
                <span
                  key={d}
                  title={`週${WEEKDAY_LABELS[idx]} (${shortDate})：${statusDesc}`}
                  className={`text-center py-0.5 rounded text-[9px] font-black leading-none ${pillStyle} ${
                    isCurrentSelected
                      ? (isTruant ? 'ring-1 ring-offset-1 ring-white/70 ring-offset-[#5C3A21]' : 'ring-1 ring-offset-1 ring-[#3F454A]/50')
                      : ''
                  }`}
                >
                  {WEEKDAY_LABELS[idx]}
                </span>
              );
            })}
          </div>

          <div className={`flex items-center justify-between text-[10px] font-bold ${isTruant ? 'text-white/90' : 'text-[#555F67]'}`}>
            <span className={
              weekLate > 0
                ? 'px-1.5 py-0.5 rounded bg-[#A8585E] text-[#FFFFFF] font-black leading-none'
                : ''
            }>
              {`本週遲到 ${weekLate} 次`}
            </span>
          </div>

          <div className="flex items-center justify-between gap-1 flex-wrap">
            <span title={`連續準時 ${st.streak}/3 天`} className="text-[10px] font-black text-[#4F6151] bg-[#FFFFFF]/90 px-1 py-0.5 rounded tracking-tighter leading-none">
              {'⭐'.repeat(Math.min(3, st.streak))}{'☆'.repeat(Math.max(0, 3 - st.streak))}
            </span>
            {st.shields > 0 && (
              isScreenLocked ? (
                <span title="榮譽盾牌" className="inline-flex items-center gap-0.5 text-[10px] font-black text-[#4E5A64] bg-[#FFFFFF]/90 px-1 py-0.5 rounded leading-none">
                  <Shield className="w-2.5 h-2.5" />×{st.shields}
                </span>
              ) : (
                <button
                  onClick={(e) => { e.stopPropagation(); setShieldTargetStudent(student); }}
                  title="點擊登記上課使用盾牌（折抵任務）"
                  className="inline-flex items-center gap-0.5 text-[10px] font-black text-[#2D3D4A] bg-[#FFFFFF] hover:bg-[#5C7488] hover:text-[#FFFFFF] border border-[#99A8B5] px-1.5 py-0.5 rounded shadow-sm transition leading-none"
                >
                  <Shield className="w-2.5 h-2.5" />×{st.shields}
                </button>
              )
            )}
            {(Number(rec.usedShields) || 0) > 0 && (
              isScreenLocked ? (
                <span title="今日已使用盾牌" className="inline-flex items-center text-[10px] font-black text-[#3F5364] bg-[#DFE4E8] px-1 py-0.5 rounded leading-none">
                  ✓已用盾×{rec.usedShields}
                </span>
              ) : (
                <button
                  onClick={(e) => { e.stopPropagation(); setShieldTargetStudent(student); }}
                  title="今日已使用盾牌（點擊可檢視或復原）"
                  className="inline-flex items-center text-[10px] font-black text-[#3F5364] bg-[#DFE4E8] hover:bg-[#CCD2D6] px-1 py-0.5 rounded transition leading-none"
                >
                  ✓已用盾×{rec.usedShields}
                </button>
              )
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-3">
      {/* 1. 精簡整合頂部看板（依分頁顯示純點名或純作業收件看板） */}
      {isCollectionScope ? (
        <div className="bg-gradient-to-r from-[#5C7488] via-[#6E808E] to-[#7F9482] rounded-3xl px-4 py-3.5 text-white shadow-md flex flex-col lg:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <div className="bg-white/15 backdrop-blur-md p-2.5 rounded-2xl shrink-0">
              <CheckSquare className="w-7 h-7 text-white" />
            </div>
            <div>
              <div className="text-xs font-bold text-white/90 flex flex-wrap items-center gap-2">
                <span>📋 {classTitle} 作業與收件・{dateLabel}</span>
                <span className="px-2 py-0.5 rounded-full bg-white/15 text-[11px] font-bold">
                  {seatingSourceLabel || '最新座位表'}
                </span>
                {isScreenLocked && (
                  <span className="px-2 py-0.5 rounded-full bg-[#976666] text-white text-[11px] font-black">
                    🔒 檢視鎖定中
                  </span>
                )}
              </div>
              <div className="text-xl sm:text-2xl font-black tracking-wide leading-tight mt-0.5">
                {mode === 'collect'
                  ? (activeCollection ? `目前點收：${activeCollection.title}` : '作業與回條點收')
                  : (todayRecord.noContactBook ? '今日聯絡簿：免收' : '目前點收：今日聯絡簿')}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center lg:justify-end gap-2">
            <div className="flex items-center gap-1.5 bg-black/15 backdrop-blur-md px-3 py-1.5 rounded-2xl text-xs font-bold">
              <span className="px-1.5">
                聯絡簿未交 <strong className="text-base font-black ml-0.5">{todayRecord.noContactBook ? '免收' : todayContactUnsubmittedCount}</strong>
              </span>
              <span className="text-white/30">|</span>
              <span className="px-1.5">
                進行中收件 <strong className="text-base font-black ml-0.5">{activeCollections.length}</strong> 項
              </span>
              {activeCollection && mode === 'collect' && (() => {
                const subSet = new Set(ensureArray(activeCollection.submitted).map(String));
                const curUnsub = students.filter(s => !subSet.has(String(s.number))).length;
                return (
                  <>
                    <span className="text-white/30">|</span>
                    <span className="px-1.5">
                      本項尚缺 <strong className="text-base font-black ml-0.5">{curUnsub}</strong>
                    </span>
                  </>
                );
              })()}
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-gradient-to-r from-[#5F6F7D] via-[#757E88] to-[#87998A] rounded-3xl px-4 py-3.5 text-white shadow-md flex flex-col lg:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <div className="bg-white/15 backdrop-blur-md p-2.5 rounded-2xl shrink-0">
              <Clock className="w-7 h-7 text-white" />
            </div>
            <div>
              <div className="text-xs font-bold text-white/90 flex flex-wrap items-center gap-2">
                <span>☀️ {classTitle} 早自習・{dateLabel}</span>
                <span className="px-2 py-0.5 rounded-full bg-white/15 text-[11px] font-bold">
                  {seatingSourceLabel || '最新座位表'}
                </span>
                {isScreenLocked && (
                  <span className="px-2 py-0.5 rounded-full bg-[#976666] text-white text-[11px] font-black">
                    🔒 學生大屏鎖定中
                  </span>
                )}
              </div>
              <div className="text-3xl sm:text-4xl font-black tracking-wider font-mono leading-tight mt-0.5">
                {timeHMS}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center lg:justify-end gap-2">
            <div className="flex items-center gap-1.5 bg-black/15 backdrop-blur-md px-3 py-1.5 rounded-2xl text-xs font-bold">
              <span className="px-1.5">遲到 <strong className="text-base font-black ml-0.5">{todayLateCount}</strong></span>
              <span className="text-white/30">|</span>
              <span className="px-1.5">請假/曠課 <strong className="text-base font-black ml-0.5">{todayLeaveCount}/{todayTruantCount}</strong></span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-black">
              <button
                type="button"
                onClick={() => setActiveReminder({ type: 'quickReport', isPreview: true })}
                title="點擊預覽提醒並查看速報表填寫時間或立即同步"
                className={`px-2.5 py-1 rounded-xl border transition flex items-center gap-1 whitespace-nowrap ${
                  isSelectedQuickReportDone
                    ? 'bg-[#DCE7DC] border-[#A9B7AA] text-[#2F4631] hover:bg-white'
                    : 'bg-black/15 border-white/25 text-white/95 hover:bg-black/25'
                }`}
              >
                <span>{isSelectedQuickReportDone ? `✅ 速報表 ${selectedQuickReportTimeLabel}` : '⏳ 速報表未填'}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveReminder({ type: 'lunch', isPreview: true })}
                title="點擊預覽提醒並查看小當家填寫時間或立即同步"
                className={`px-2.5 py-1 rounded-xl border transition flex items-center gap-1 whitespace-nowrap ${
                  isSelectedLunchDone
                    ? 'bg-[#DCE7DC] border-[#A9B7AA] text-[#2F4631] hover:bg-white'
                    : 'bg-black/15 border-white/25 text-white/95 hover:bg-black/25'
                }`}
              >
                <span>{isSelectedLunchDone ? `✅ 小當家 ${selectedLunchTimeLabel}` : '⏳ 小當家未填'}</span>
              </button>
            </div>

            <div className="inline-flex bg-black/20 p-1 rounded-2xl">
              <button
                type="button"
                onClick={() => setBoardView('compact')}
                className={`px-3 py-1.5 rounded-xl text-xs font-black transition ${
                  boardView === 'compact' ? 'bg-white text-[#4A5560] shadow-sm' : 'text-white/90 hover:bg-white/10'
                }`}
              >
                🪑 早自習點名
              </button>
              <button
                type="button"
                onClick={() => setBoardView('broadcast')}
                className={`px-3 py-1.5 rounded-xl text-xs font-black transition flex items-center gap-1 ${
                  boardView === 'broadcast' ? 'bg-[#F5C55B] text-[#5C3D00] shadow-sm' : 'text-white/90 hover:bg-white/10'
                }`}
              >
                💡 廣播 & 調課
                {(todayScheduleChanges.length > 0 || litBroadcastStudentList.length > 0) && (
                  <span className="px-1.5 py-0.5 rounded-full bg-[#976666] text-white text-[10px] leading-none">
                    {todayScheduleChanges.length + litBroadcastStudentList.length}
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. 合併提醒列（僅早自習點名顯示） */}
      {!isCollectionScope && boardView === 'compact' && (currentMemoObj.text || todayScheduleChanges.length > 0 || litBroadcastStudentList.length > 0 || !isScreenLocked) && (
        <div className="bg-white border border-[#DBD2C9] rounded-2xl px-4 py-2.5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs sm:text-sm min-w-0 flex-1">
            {currentMemoObj.text ? (
              <div className="flex items-start gap-1.5 min-w-0">
                <span className="px-2 py-0.5 rounded-lg bg-[#976666] text-white text-[11px] font-black shrink-0 mt-0.5">📢 老師轉達</span>
                <span className="font-black text-[#3F454A] whitespace-pre-wrap">{currentMemoObj.text}</span>
              </div>
            ) : !isScreenLocked ? (
              <span className="text-xs font-bold text-slate-400">📢 今日尚未填寫轉達事項</span>
            ) : null}

            {todayScheduleChanges.length > 0 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-[#F5ECEC] text-[#835555] border border-[#D8BEBE] text-xs font-black">
                📅 今日調課：{todayScheduleChanges.map(c => `第${c.period}節 ${c.subject}${c.teacher ? `(${c.teacher})` : ''}`).join('、')}
              </span>
            )}

            {litBroadcastStudentList.length > 0 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-[#FFF8E1] text-[#9A6700] border border-[#E5C98B] text-xs font-black">
                💡 廣播點名：{litBroadcastStudentList.map(s => `${s.number}號${s.name}`).join('、')}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!isScreenLocked && (
              <button
                type="button"
                onClick={() => handleOpenEditMemo(selectedDate)}
                className="px-2.5 py-1 rounded-xl bg-[#F5ECEC] hover:bg-[#EBDDDD] text-[#835555] font-black text-xs transition"
              >
                ✏️ {currentMemoObj.text ? '編輯轉達' : '新增轉達'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setBoardView('broadcast')}
              className="px-2.5 py-1 rounded-xl bg-[#FFF8E1] hover:bg-[#FEF3C7] text-[#9A6700] border border-[#E5C98B] font-black text-xs transition"
            >
              看全部廣播 ({sheetBroadcasts.length})
            </button>
          </div>
        </div>
      )}

      {/* 完整「💡 校園無聲廣播 ＆ 代調課」大屏（僅早自習點名顯示） */}
      {!isCollectionScope && boardView === 'broadcast' && (
        <div className="bg-[#FFFBEB] border-2 border-[#E0A83B] rounded-2xl p-3.5 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setBoardView('compact')}
                className="px-3 py-1.5 rounded-xl bg-[#5C7488] hover:bg-[#4A6072] text-white font-black text-xs shadow-sm"
              >
                ← 返回座位點名
              </button>
              <span className="text-sm font-black text-[#9A6700]">
                💡 校園無聲廣播 ＆ 代調課（共 {sheetBroadcasts.length} 則公告）
              </span>
              {broadcastLastSync && (
                <span className="text-[11px] font-bold text-[#9A7A3A] bg-white/80 px-2 py-0.5 rounded-full border border-[#F0D28A]">
                  ✅ 已同步 {broadcastLastSync}（每分鐘自動更新）
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="inline-flex bg-white p-0.5 rounded-xl border border-[#E0A83B]">
                <button
                  type="button"
                  onClick={() => setBroadcastLayoutMode('grid')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-black transition ${
                    broadcastLayoutMode === 'grid' ? 'bg-[#5C7488] text-white' : 'text-[#5C7488] hover:bg-[#EDF1F4]'
                  }`}
                >
                  ⊞ 四宮格 (A)
                </button>
                <button
                  type="button"
                  onClick={() => setBroadcastLayoutMode('tabs')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-black transition ${
                    broadcastLayoutMode === 'tabs' ? 'bg-[#5C7488] text-white' : 'text-[#5C7488] hover:bg-[#EDF1F4]'
                  }`}
                >
                  📑 分頁 (B)
                </button>
              </div>
              <button
                type="button"
                disabled={broadcastSyncing}
                onClick={() => loadSchoolBroadcasts(true)}
                className="px-2.5 py-1.5 rounded-xl bg-white border border-[#E0A83B] text-[#9A6700] hover:bg-[#FEF3C7] font-black text-xs flex items-center gap-1"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${broadcastSyncing ? 'animate-spin' : ''}`} />
                {broadcastSyncing ? '同步中...' : '同步'}
              </button>
              <a
                href={BROADCAST_SHEET_VIEW_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1.5 rounded-xl bg-white border border-[#E0A83B] text-[#9A6700] hover:bg-[#FEF3C7] font-bold text-xs flex items-center gap-1"
              >
                <ExternalLink className="w-3 h-3" /> 試算表
              </a>
              <button
                type="button"
                onClick={() => setShowScheduleDebug(v => !v)}
                className="px-2.5 py-1.5 rounded-xl bg-white border border-[#DBD2C9] text-slate-600 hover:bg-slate-100 font-bold text-xs"
              >
                🔍 診斷
              </button>
            </div>
          </div>

          {broadcastError && (
            <div className="bg-rose-50 border border-rose-200 rounded-xl px-3 py-2 text-xs font-bold text-rose-700 flex flex-wrap items-center justify-between gap-2">
              <span>⚠️ 試算表抓取失敗：{broadcastError}（請確認該試算表已設為「知道連結的任何人均可檢視」）</span>
              <button type="button" onClick={() => loadSchoolBroadcasts(true)} className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-black text-[11px]">重試</button>
            </div>
          )}

          {showScheduleDebug && sheetDebugInfo && (
            <div className="bg-white/95 border border-slate-300 rounded-xl p-3 text-[11px] font-mono text-slate-700 space-y-1 overflow-x-auto">
              <div className="font-bold text-indigo-700">
                來源：{sheetDebugInfo.source} ｜ 目標班號：{sheetDebugInfo.targetClassCode} ｜ 表內偵測班號：{sheetDebugInfo.detectedClasses?.join(', ') || '無'} ｜ 表頭列：{sheetDebugInfo.headerRow}（{sheetDebugInfo.periodColsCount} 節）
              </div>
              {sheetDebugInfo.sheetStatus && (
                <div className="font-bold text-amber-800 bg-amber-50 px-2 py-1 rounded-lg border border-amber-200">
                  任務判定｜日期：{sheetDebugInfo.sheetStatus.updatedDate || '未偵測'} ｜
                  速報表：{sheetDebugInfo.sheetStatus.quickReport || 'null'}({sheetDebugInfo.sheetStatus.quickReportTime || '無時間'}) ｜
                  小當家：{sheetDebugInfo.sheetStatus.lunch || 'null'}({sheetDebugInfo.sheetStatus.lunchTime || '無時間'})
                </div>
              )}
              {ensureArray(sheetDebugInfo.statusDebugRows).map((r, i) => (
                <div key={`st-${i}`} className="whitespace-nowrap text-emerald-700">
                  [{r.label} R{r.rowIdx}]: {r.cells.map((c, idx) => `[${idx}:${c || '·'}]`).join(' ')}
                </div>
              ))}
              {ensureArray(sheetDebugInfo.debugRows).map(r => (
                <div key={r.rowIdx} className="whitespace-nowrap text-slate-600">
                  R{r.rowIdx}: {r.cells.map((c, idx) => `[${idx}:${c || '·'}]`).join(' ')}
                </div>
              ))}
            </div>
          )}

          {/* 置頂代調課通知與第 1~8 節燈號條 */}
          <div className="bg-white rounded-2xl p-3 border-2 border-[#C09D9B] space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs sm:text-sm font-black text-[#835555]">
                📅 {classTitle} 代調課課表異動（今日 {todayScheduleChanges.length} 筆／近期共 {sheetScheduleChanges.length} 筆）
              </span>
              {sheetScheduleDates.length > 0 && (
                <span className="text-[11px] font-bold text-slate-500">
                  已同步課表日期：{sheetScheduleDates.join('、')}
                </span>
              )}
            </div>

            {todayScheduleChanges.length > 0 ? (
              <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
                {[1, 2, 3, 4, 5, 6, 7, 8].map(p => {
                  const found = todayScheduleChanges.find(c => Number(c.period) === p);
                  return (
                    <div
                      key={p}
                      className={`rounded-xl p-2 text-center border transition ${
                        found
                          ? 'bg-[#976666] text-white border-[#7F5252] shadow-sm'
                          : 'bg-slate-50 text-slate-400 border-slate-200'
                      }`}
                    >
                      <div className="text-[10px] font-black opacity-90">第 {p} 節</div>
                      <div className="text-xs font-black truncate mt-0.5">{found ? found.subject : '—'}</div>
                      {found?.teacher && <div className="text-[10px] font-bold opacity-95 truncate">{found.teacher}</div>}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="text-xs font-bold text-[#4F6151] bg-[#EEF2EE] px-3 py-2 rounded-xl border border-[#CCD2CC]">
                ✅ 今日（{selectedDate}）無代調課異動
              </div>
            )}

            {upcomingScheduleChanges.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1 border-t border-slate-100">
                <span className="text-[11px] font-black text-slate-500 self-center">近期預告：</span>
                {upcomingScheduleChanges.map(ch => (
                  <span key={ch.id} className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-[#F5ECEC] text-[#7A4444] border border-[#D8BEBE] text-xs font-black">
                    {ch.rawDate} {ch.weekday} 第{ch.period}節 {ch.subject}{ch.teacher ? `（${ch.teacher}）` : ''}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* 四大處室無聲廣播內容（A 四宮格並排 / B 分頁標籤切換） */}
          {broadcastLayoutMode === 'grid' ? (
            <div className="space-y-2.5">
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-2.5">
                {BROADCAST_DEPARTMENTS.map(dept => {
                  const items = broadcastsByDept[dept.id] || [];
                  return (
                    <div key={dept.id} className={`${dept.bg} border-2 ${dept.border} rounded-2xl p-2.5 flex flex-col gap-2`}>
                      <div className="flex items-center justify-between pb-1.5 border-b border-black/10">
                        <span className={`text-xs sm:text-sm font-black ${dept.title}`}>
                          {dept.icon} {dept.label}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-black leading-none ${dept.badge}`}>
                          {items.length}
                        </span>
                      </div>
                      <div className="space-y-1.5 max-h-72 overflow-y-auto pr-0.5">
                        {items.length === 0 ? (
                          <div className="text-[11px] font-bold text-slate-400 text-center py-4">目前無通知</div>
                        ) : (
                          items.map(item => (
                            <div
                              key={item.id}
                              className={`bg-white/95 rounded-xl p-2 border text-xs space-y-1 ${
                                item.isClassRelevant ? 'border-[#D99B26] ring-1 ring-[#F5C55B]' : 'border-black/10'
                              }`}
                            >
                              <div className="flex flex-wrap items-center gap-1">
                                {item.group && (
                                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-black leading-none ${dept.badge}`}>
                                    {item.group}
                                  </span>
                                )}
                                {item.isClassRelevant && (
                                  <span className="px-1.5 py-0.5 rounded bg-[#D99B26] text-white text-[10px] font-black leading-none">
                                    📌 本班相關
                                  </span>
                                )}
                              </div>
                              <p className="font-bold text-slate-800 whitespace-pre-wrap leading-snug">{item.content}</p>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {(broadcastsByDept.其他 || []).length > 0 && (
                <div className="bg-[#FAF8F5] border-2 border-[#DBD2C9] rounded-2xl p-2.5 space-y-1.5">
                  <div className="text-xs font-black text-[#4A5056]">
                    🏫 其他／全校通知 ({broadcastsByDept.其他.length})
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto pr-0.5">
                    {broadcastsByDept.其他.map(item => (
                      <div key={item.id} className="bg-white rounded-xl p-2 border border-[#DBD2C9] text-xs font-bold text-slate-800 whitespace-pre-wrap">
                        {item.group && <span className="inline-block mr-1.5 px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-black">{item.group}</span>}
                        {item.content}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-1.5">
                {['全部', '教務處', '學務處', '總務處', '輔導室', ...((broadcastsByDept.其他 || []).length > 0 ? ['其他'] : [])].map(tabName => {
                  const cnt = tabName === '全部' ? sheetBroadcasts.length : (broadcastsByDept[tabName] || []).length;
                  const active = broadcastActiveDeptTab === tabName;
                  return (
                    <button
                      key={tabName}
                      type="button"
                      onClick={() => setBroadcastActiveDeptTab(tabName)}
                      className={`px-3 py-1 rounded-xl text-xs font-black border transition ${
                        active ? 'bg-[#5C7488] text-white border-[#5C7488] shadow-sm' : 'bg-white text-slate-600 border-[#E8D5A3] hover:bg-[#FEF3C7]'
                      }`}
                    >
                      {tabName} ({cnt})
                    </button>
                  );
                })}
              </div>
              <div className="space-y-1.5 max-h-80 overflow-y-auto pr-1">
                {(broadcastActiveDeptTab === '全部' ? sheetBroadcasts : (broadcastsByDept[broadcastActiveDeptTab] || [])).map(item => (
                  <div key={item.id} className={`bg-white rounded-xl p-2.5 border text-xs space-y-1 ${item.isClassRelevant ? 'border-[#D99B26] ring-1 ring-[#F5C55B]' : 'border-[#E8D5A3]'}`}>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-1.5 py-0.5 rounded bg-[#5C7488] text-white text-[10px] font-black leading-none">{item.department}</span>
                      {item.group && <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-black leading-none">{item.group}</span>}
                      {item.isClassRelevant && <span className="px-1.5 py-0.5 rounded bg-[#D99B26] text-white text-[10px] font-black leading-none">📌 本班相關</span>}
                    </div>
                    <p className="font-bold text-slate-800 whitespace-pre-wrap leading-snug">{item.content}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 點名控制列／作業收件控制列、整合焦點名單與座位表 */}
      {(isCollectionScope || boardView !== 'broadcast') && (
        <>
          {isCollectionScope ? (
            isScreenLocked ? (
              <div className="bg-white rounded-2xl px-3.5 py-2.5 border border-[#DBD2C9] shadow-sm flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-[#4A5056]">
                  <Lock className="w-4 h-4 text-[#976666] shrink-0" />
                  <span>目前為檢視模式：可查看尚未繳交名單（如需點收或發送催交請老師解鎖）</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button onClick={() => setIsTeacherView(v => !v)} className="px-2.5 py-1.5 rounded-xl bg-slate-100 text-[#5B656E] font-bold text-xs flex items-center gap-1">
                    <ArrowUpDown className="w-3.5 h-3.5" /> {isTeacherView ? '講台視角' : '學生視角'}
                  </button>
                  <button
                    onClick={() => { setUnlockPwd(''); setUnlockErr(''); setShowUnlockModal(true); }}
                    className="px-3.5 py-1.5 rounded-xl bg-[#976666] hover:bg-[#7F5252] text-white font-black text-xs flex items-center gap-1 shadow-sm"
                  >
                    <Unlock className="w-3.5 h-3.5" /> 老師解鎖
                  </button>
                </div>
              </div>
            ) : (
              <div className="bg-white rounded-2xl p-3 shadow-sm border border-[#DBD2C9] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex flex-wrap items-center gap-1 bg-[#F2EFEA] p-1 rounded-xl">
                    <button
                      onClick={() => { setMode('contact'); setFocusTab('contact'); }}
                      className={`px-3.5 py-1.5 rounded-lg font-black text-xs transition ${mode === 'contact' ? 'bg-[#738A75] text-white shadow-sm' : 'text-[#4F6151] hover:bg-white/70'}`}
                    >
                      📓 聯絡簿
                    </button>
                    <button
                      onClick={() => { setMode('collect'); setFocusTab('collect'); }}
                      className={`px-3.5 py-1.5 rounded-lg font-black text-xs transition ${mode === 'collect' ? 'bg-[#5C7488] text-white shadow-sm' : 'text-[#4A6072] hover:bg-white/70'}`}
                    >
                      📋 作業／收件 ({activeCollections.length})
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {undoStack.length > 0 && (
                      <button
                        type="button"
                        onClick={handleUndoLastAction}
                        title={`恢復上一動：${undoStack[0].label}（快捷鍵 Ctrl+Z）`}
                        className="px-2.5 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 font-black text-xs flex items-center gap-1"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> 恢復 ({undoStack.length})
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openLineMissingModal('ALL')}
                      className="px-3 py-1.5 rounded-xl bg-[#06C755] hover:bg-[#05B34C] text-white font-black text-xs flex items-center gap-1 shadow-sm transition"
                    >
                      <Send className="w-3.5 h-3.5" /> LINE 催交
                      {incompleteMissingItemCount > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full bg-white text-[#058F3D] text-[10px] leading-none font-black">
                          {incompleteMissingItemCount}
                        </span>
                      )}
                    </button>
                    <button
                      onClick={() => { setIsScreenLocked(true); showToast('🔒 已鎖定畫面，避免學生誤觸修改'); }}
                      className="px-3 py-1.5 rounded-xl bg-[#976666] hover:bg-[#7F5252] text-white font-black text-xs flex items-center gap-1 shadow-sm transition"
                    >
                      <Lock className="w-3.5 h-3.5" /> 鎖定
                    </button>
                  </div>
                </div>

                <div className="pt-2 border-t border-[#EFECE6] flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1">
                      <Calendar className="w-3.5 h-3.5 text-slate-500" />
                      <input type="date" value={selectedDate} onChange={(e) => setSelectedDate(e.target.value)} className="bg-transparent text-xs font-bold text-slate-700 outline-none" />
                    </div>
                    <button onClick={() => setIsTeacherView(v => !v)} className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold flex items-center gap-1">
                      <ArrowUpDown className="w-3.5 h-3.5" /> {isTeacherView ? '講台視角' : '學生視角'}
                    </button>
                  </div>
                  <div className="text-[11px] font-bold text-slate-400">
                    點選下方座位或名單即可登記「已繳交」
                  </div>
                </div>

                {mode === 'contact' && (
                  <div className="pt-2 border-t border-[#E6DFD6] flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold text-[#555F67]">
                      {todayRecord.noContactBook
                        ? '🌿 今日已設為「不用繳聯絡簿」，系統不會列入未交提醒。'
                        : `📓 點選下方座位代表「已繳交聯絡簿」，目前尚有 ${todayContactUnsubmittedCount} 位未交（請假/曠課自動略過）。`}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {!todayRecord.noContactBook && (
                        <>
                          <button onClick={() => handleMarkAllContactSubmitted(true)} className="px-3 py-1 rounded-xl bg-[#EEF2EE] hover:bg-[#DFE7DF] text-[#4F6151] font-black text-xs">
                            全部標記已交
                          </button>
                          <button onClick={() => handleMarkAllContactSubmitted(false)} className="px-3 py-1 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-xs">
                            重設未交
                          </button>
                        </>
                      )}
                      <button
                        onClick={handleToggleNoContactBook}
                        className={`px-3 py-1 rounded-xl font-black text-xs transition ${
                          todayRecord.noContactBook
                            ? 'bg-[#738A75] text-white'
                            : 'bg-[#EFEAE3] hover:bg-[#E4DDD4] text-[#6B5C4D] border border-[#C7B9A9]'
                        }`}
                      >
                        {todayRecord.noContactBook ? '✓ 今日不用繳聯絡簿（點此恢復）' : '🚫 今天不用繳聯絡簿'}
                      </button>
                    </div>
                  </div>
                )}

                {mode === 'collect' && (
                  <div className="pt-2 border-t border-[#E6DFD6] flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {activeCollections.length === 0 ? (
                        <span className="text-xs font-bold text-slate-400">尚未建立收件項目，請在右側新增（例如：同意書、回條、學習單）</span>
                      ) : (
                        activeCollections.map(col => {
                          const subSet = new Set(ensureArray(col.submitted).map(String));
                          const unsubCnt = students.filter(s => !subSet.has(String(s.number))).length;
                          const isActive = activeCollection?.id === col.id;
                          return (
                            <button
                              key={col.id}
                              onClick={() => setActiveCollectionId(col.id)}
                              className={`px-3 py-1 rounded-xl text-xs font-black border transition ${
                                isActive ? 'bg-[#5C7488] text-white border-[#5C7488] shadow-sm' : 'bg-white text-[#4A5056] border-[#DBD2C9] hover:border-[#7A848D]'
                              }`}
                            >
                              📋 {col.title}（未交 {unsubCnt}）
                            </button>
                          );
                        })
                      )}
                    </div>
                    <form onSubmit={handleAddCollection} className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={newCollectionTitle}
                        onChange={e => setNewCollectionTitle(e.target.value)}
                        placeholder="輸入要收的項目（如：同意書）"
                        className="bg-white border border-[#DBD2C9] rounded-xl px-3 py-1 text-xs font-bold outline-none focus:border-[#5C7488] w-44"
                      />
                      <button type="submit" className="px-3 py-1 rounded-xl bg-[#5C7488] hover:bg-[#4A6072] text-white font-black text-xs flex items-center gap-1">
                        <Plus className="w-3.5 h-3.5" /> 新增收件
                      </button>
                    </form>
                  </div>
                )}
              </div>
            )
          ) : isScreenLocked ? (
            <div className="bg-white rounded-2xl px-3.5 py-2.5 border border-[#DBD2C9] shadow-sm flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-[#6D4D4D]">
                <Lock className="w-4 h-4 text-[#976666] shrink-0" />
                <span>點自己座位：第 1 次登記遲到、第 2 次登記到校時間</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {drawWinners.length > 0 && (
                  <button
                    onClick={() => setDrawWinners([])}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-100 text-[#3F5364] font-bold text-xs"
                  >
                    清除中籤
                  </button>
                )}
                <a
                  href={LUNCH_FORM_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={isSelectedLunchDone ? `${selectedDate} 小當家已完成（${selectedLunchTimeLabel}）` : `開啟 ${selectedDate} 午餐「小當家」填寫表單`}
                  className={`px-3 py-1.5 rounded-xl text-white font-black text-xs flex items-center gap-1 shadow-sm transition whitespace-nowrap ${
                    isSelectedLunchDone ? 'bg-[#738A75] hover:bg-[#5F7561]' : 'bg-[#D98A4E] hover:bg-[#C2763D]'
                  }`}
                >
                  {isSelectedLunchDone ? `✓ 小當家 ${selectedLunchTimeLabel}` : '🍱 小當家'}
                </a>
                <button
                  onClick={handleSubmitSpeedReport}
                  disabled={reportStatus === 'sending'}
                  title={isSelectedQuickReportDone ? `${selectedDate} 速報表已送出（${selectedQuickReportTimeLabel}）` : `一鍵送出 ${selectedDate} 出缺勤速報表`}
                  className={`px-3 py-1.5 rounded-xl font-black text-xs flex items-center gap-1 shadow-sm transition text-white whitespace-nowrap ${
                    reportStatus === 'done' || (reportStatus === 'idle' && isSelectedQuickReportDone)
                      ? 'bg-[#738A75] hover:bg-[#5F7561]'
                      : reportStatus === 'error'
                      ? 'bg-[#D9534F]'
                      : reportStatus === 'sending'
                      ? 'bg-slate-400 cursor-not-allowed'
                      : 'bg-[#5B7C99] hover:bg-[#4A6882]'
                  }`}
                >
                  {reportStatus === 'sending' && '⏳ 送出中...'}
                  {reportStatus === 'done' && '✓ 已送出速報表'}
                  {reportStatus === 'error' && '⚠️ 送出失敗'}
                  {reportStatus === 'idle' && (isSelectedQuickReportDone ? `✓ 速報表 ${selectedQuickReportTimeLabel}` : '📤 速報表')}
                </button>
                <button
                  onClick={() => setShowDrawModal(true)}
                  className="px-3 py-1.5 rounded-xl bg-[#5C7488] hover:bg-[#4A6072] text-white font-black text-xs flex items-center gap-1 shadow-sm transition"
                >
                  🎲 抽籤
                </button>
                <button onClick={() => setIsTeacherView(v => !v)} className="px-2.5 py-1.5 rounded-xl bg-slate-100 text-[#5B656E] font-bold text-xs flex items-center gap-1">
                  <ArrowUpDown className="w-3.5 h-3.5" /> {isTeacherView ? '講台視角' : '學生視角'}
                </button>
                <button
                  onClick={() => { setUnlockPwd(''); setUnlockErr(''); setShowUnlockModal(true); }}
                  className="px-3.5 py-1.5 rounded-xl bg-[#976666] hover:bg-[#7F5252] text-white font-black text-xs flex items-center gap-1 shadow-sm"
                >
                  <Unlock className="w-3.5 h-3.5" /> 老師解鎖
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-2xl p-3 shadow-sm border border-[#DBD2C9] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex flex-wrap items-center gap-1 bg-[#F2EFEA] p-1 rounded-xl">
                  <button onClick={() => setMode('late')} className={`px-3 py-1.5 rounded-lg font-black text-xs transition ${mode === 'late' ? 'bg-[#A8585E] text-[#FFFFFF] shadow-sm' : 'text-[#7A4449] hover:bg-[#FFFFFF]/80'}`}>
                    ⏰ 遲到
                  </button>
                  <button onClick={() => setMode('leave')} className={`px-3 py-1.5 rounded-lg font-black text-xs transition ${mode === 'leave' ? 'bg-[#6B7280] text-[#FFFFFF] shadow-sm' : 'text-[#4B5563] hover:bg-[#FFFFFF]/80'}`}>
                    🏥 請假
                  </button>
                  <button onClick={() => setMode('truant')} className={`px-3 py-1.5 rounded-lg font-black text-xs transition ${mode === 'truant' ? 'bg-[#5C3A21] text-[#FFFFFF] shadow-sm' : 'text-[#5C3A21] hover:bg-[#FFFFFF]/80'}`}>
                    🚨 曠課
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {undoStack.length > 0 && (
                    <button
                      type="button"
                      onClick={handleUndoLastAction}
                      title={`恢復上一動：${undoStack[0].label}（快捷鍵 Ctrl+Z）`}
                      className="px-2.5 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 font-black text-xs flex items-center gap-1"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> 恢復 ({undoStack.length})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => { setLineModalTab('notify'); setShowLineModal(true); }}
                    className="px-3 py-1.5 rounded-xl bg-[#06C755] hover:bg-[#05B34C] text-white font-black text-xs flex items-center gap-1 shadow-sm transition"
                  >
                    <Send className="w-3.5 h-3.5" /> LINE 通知
                    {lateNotArrivedList.length > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-white text-[#058F3D] text-[10px] leading-none font-black">
                        {lateNotArrivedList.length}
                      </span>
                    )}
                  </button>
                  <button
                    onClick={handleSubmitSpeedReport}
                    disabled={reportStatus === 'sending'}
                    title={isSelectedQuickReportDone ? `${selectedDate} 速報表已送出（${selectedQuickReportTimeLabel}）` : `一鍵送出 ${selectedDate} 出缺勤速報表`}
                    className={`px-3 py-1.5 rounded-xl font-black text-xs flex items-center gap-1 shadow-sm transition text-white whitespace-nowrap ${
                      reportStatus === 'done' || (reportStatus === 'idle' && isSelectedQuickReportDone)
                        ? 'bg-[#738A75] hover:bg-[#5F7561]'
                        : reportStatus === 'error'
                        ? 'bg-[#D9534F]'
                        : reportStatus === 'sending'
                        ? 'bg-slate-400 cursor-not-allowed'
                        : 'bg-[#5B7C99] hover:bg-[#4A6882]'
                    }`}
                  >
                    {reportStatus === 'sending' && '⏳ 送出中...'}
                    {reportStatus === 'done' && '✓ 已送出'}
                    {reportStatus === 'error' && '⚠️ 重試'}
                    {reportStatus === 'idle' && (isSelectedQuickReportDone ? `✓ 速報表 ${selectedQuickReportTimeLabel}` : '📤 速報表')}
                  </button>
                  <a
                    href={LUNCH_FORM_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={isSelectedLunchDone ? `${selectedDate} 小當家已完成（${selectedLunchTimeLabel}）` : `開啟 ${selectedDate} 午餐「小當家」填寫表單`}
                    className={`px-3 py-1.5 rounded-xl text-white font-black text-xs flex items-center gap-1 shadow-sm transition whitespace-nowrap ${
                      isSelectedLunchDone ? 'bg-[#738A75] hover:bg-[#5F7561]' : 'bg-[#D98A4E] hover:bg-[#C2763D]'
                    }`}
                  >
                    {isSelectedLunchDone ? `✓ 小當家 ${selectedLunchTimeLabel}` : '🍱 小當家'}
                  </a>
                  {!todayRecord.settled ? (
                    <button onClick={handleSettleDay} className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-black text-xs flex items-center gap-1 shadow-sm transition">
                      <Sparkles className="w-3.5 h-3.5" /> 結算今日
                    </button>
                  ) : (
                    <button onClick={handleUndoSettle} className="px-3 py-1.5 rounded-xl bg-emerald-100 hover:bg-amber-100 text-emerald-800 font-black text-xs flex items-center gap-1 transition">
                      <RotateCcw className="w-3.5 h-3.5" /> 已結算
                    </button>
                  )}
                  <button
                    onClick={() => { setIsScreenLocked(true); showToast('🔒 已鎖定大屏，學生無法修改資料'); }}
                    className="px-3 py-1.5 rounded-xl bg-[#976666] hover:bg-[#7F5252] text-white font-black text-xs flex items-center gap-1 shadow-sm transition"
                  >
                    <Lock className="w-3.5 h-3.5" /> 鎖定
                  </button>
                </div>
              </div>

              <div className="pt-2 border-t border-[#EFECE6] flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1">
                    <Calendar className="w-3.5 h-3.5 text-slate-500" />
                    <input type="date" value={selectedDate} onChange={(e) => setSelectedDate(e.target.value)} className="bg-transparent text-xs font-bold text-slate-700 outline-none" />
                  </div>
                  <button onClick={() => setIsTeacherView(v => !v)} className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold flex items-center gap-1">
                    <ArrowUpDown className="w-3.5 h-3.5" /> {isTeacherView ? '講台視角' : '學生視角'}
                  </button>
                  <button onClick={() => setShowDrawModal(true)} className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold">
                    🎲 幸運抽籤
                  </button>
                  {drawWinners.length > 0 && (
                    <button onClick={() => setDrawWinners([])} className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 font-bold">
                      清除中籤
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveReminder({ type: 'quickReport', isPreview: true })}
                    title="預覽 08:15 速報表與 12:20 小當家定時提醒彈窗"
                    className="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-bold flex items-center gap-1"
                  >
                    <Bell className="w-3.5 h-3.5" /> 預覽提醒
                  </button>
                  <button onClick={handleExportCSV} className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold flex items-center gap-1">
                    <Download className="w-3.5 h-3.5" /> 匯出 CSV
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 3. 整合焦點追蹤卡（各分頁僅保留對應的 2 個頁籤） */}
          <div className="bg-white border border-[#DBD2C9] rounded-2xl shadow-sm overflow-hidden">
            <div className="px-3 py-2 bg-[#F7F5F0] border-b border-[#EAE4DC] flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1">
                {(isCollectionScope
                  ? [
                      { id: 'contact', label: '📓 聯絡簿未交', count: todayRecord.noContactBook ? '免收' : todayUnsubmittedContactList.length, activeCls: 'bg-[#738A75] text-white' },
                      { id: 'collect', label: '📋 待繳收件', count: activeCollections.length, activeCls: 'bg-[#5C7488] text-white' }
                    ]
                  : [
                      { id: 'late', label: '⏰ 遲到／缺席', count: todayLateList.length + todayAbsentList.length, activeCls: 'bg-[#A8585E] text-[#FFFFFF]' },
                      { id: 'shield', label: '🛡️ 榮譽盾牌', count: shieldHoldersList.length, activeCls: 'bg-[#5C7488] text-[#FFFFFF]' }
                    ]
                ).map(tab => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setFocusTab(tab.id);
                      if (isCollectionScope) setMode(tab.id);
                      setIsFocusPanelCollapsed(false);
                    }}
                    className={`px-3 py-1 rounded-xl text-xs font-black transition flex items-center gap-1.5 ${
                      !isFocusPanelCollapsed && focusTab === tab.id
                        ? `${tab.activeCls} shadow-sm`
                        : 'text-[#5B656E] hover:bg-white'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span className={`px-1.5 py-0.5 rounded-full text-[10px] leading-none ${
                      !isFocusPanelCollapsed && focusTab === tab.id ? 'bg-white/25 text-white' : 'bg-black/5 text-slate-600'
                    }`}>
                      {tab.count}
                    </span>
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                {!isScreenLocked && undoStack.length > 0 && (
                  <button
                    type="button"
                    onClick={handleUndoLastAction}
                    title={`恢復上一動：${undoStack[0].label}`}
                    className="px-2 py-0.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 text-[11px] font-black flex items-center gap-1"
                  >
                    <RotateCcw className="w-3 h-3" /> 恢復上一動
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsFocusPanelCollapsed(v => !v)}
                  className="px-2.5 py-1 rounded-lg text-xs font-bold text-slate-500 hover:bg-white transition"
                >
                  {isFocusPanelCollapsed ? '展開名單 ▾' : '收合 ▴'}
                </button>
              </div>
            </div>

            {!isFocusPanelCollapsed && (
              <div className="p-3">
                {/* 頁籤 1：今日遲到與缺席（僅早自習點名顯示） */}
                {!isCollectionScope && focusTab === 'late' && (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {todayLateList.length === 0 ? (
                        <div className="text-xs font-black text-[#4F6151]">🎉 目前全員準時到校</div>
                      ) : (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-black text-[#835555]">遲到：</span>
                          {todayLateList.map(({ student, rec }) => {
                            const arrivedTime = rec?.time;
                            // 尚未到校改用醒目的暖琥珀黃提醒樣式（淺底深字＋橘黃邊框），與已到校的深灰藍標籤明顯拉開
                            const pillStyle = arrivedTime
                              ? 'bg-[#7A848D] text-white border border-transparent'
                              : 'bg-[#FFF3C4] text-[#6B3F00] border-2 border-[#D98A2B] ring-2 ring-[#F5C55B]/70 shadow-sm';
                            const badgeContent = (
                              <>
                                {!arrivedTime && (
                                  <span
                                    aria-hidden="true"
                                    className="w-2 h-2 rounded-full bg-[#D97706] animate-pulse shrink-0"
                                  />
                                )}
                                <span>{student.number}號 {student.name}</span>
                                <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-black leading-none ${
                                  arrivedTime ? 'bg-white text-[#4F6151]' : 'bg-[#C97614] text-white'
                                }`}>
                                  {arrivedTime ? `${arrivedTime}到校` : '尚未到校'}
                                </span>
                              </>
                            );
                            return isScreenLocked ? (
                              <span key={student.id} className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-xl text-xs font-black ${pillStyle}`}>
                                {badgeContent}
                              </span>
                            ) : (
                              <button
                                key={student.id}
                                onClick={() => setLateFollowUpTarget({ student, customTime: arrivedTime || timeHM, leaveAllDay: true, leaveStartPeriod: 1, leaveEndPeriod: 8 })}
                                title="點擊登記到校時間或改為請假"
                                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-xl text-xs font-black shadow-sm transition cursor-pointer ${pillStyle} ${
                                  arrivedTime ? 'hover:opacity-90' : 'hover:bg-[#FFE699]'
                                }`}
                              >
                                {badgeContent}
                              </button>
                            );
                          })}
                        </div>
                      )}
                      {!isScreenLocked && lateNotArrivedList.length > 0 && (
                        <button
                          type="button"
                          onClick={() => { setLineModalTab('notify'); setShowLineModal(true); }}
                          className="px-2.5 py-1 rounded-xl bg-[#E8F8EE] hover:bg-[#06C755] hover:text-white text-[#058F3D] border border-[#A6E6BE] text-xs font-black flex items-center gap-1 transition shrink-0"
                        >
                          <Send className="w-3 h-3" /> 通知未到校家長 ({lateNotArrivedList.length})
                        </button>
                      )}
                    </div>
                    {todayAbsentList.length > 0 && (
                      <div className="pt-1.5 border-t border-slate-100 flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-black text-[#5B656E]">請假／曠課：</span>
                        {todayAbsentList.map(({ student, status, rec }) => (
                          <span
                            key={student.id}
                            className={`inline-flex items-center px-2 py-0.5 rounded-lg text-xs font-black text-[#FFFFFF] ${
                              status === 'truant' ? 'bg-[#5C3A21]' : 'bg-[#6B7280]'
                            }`}
                          >
                            {status === 'truant' ? '🚨 曠課' : `🏥 ${getLeaveLabel(rec)}`}・{student.number}號 {student.name}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* 頁籤 2：聯絡簿尚未繳交（僅作業與收件顯示） */}
                {isCollectionScope && focusTab === 'contact' && (
                  <div className="space-y-2">
                    {todayRecord.noContactBook ? (
                      <div className="text-xs font-black text-[#4F6151]">🌿 今日已設定不用繳交聯絡簿</div>
                    ) : todayUnsubmittedContactList.length === 0 ? (
                      <div className="text-xs font-black text-[#4F6151]">🎉 全班聯絡簿皆已繳交完畢！</div>
                    ) : (
                      <>
                        {!isScreenLocked && (
                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() => openLineMissingModal('CONTACT')}
                              className="px-2.5 py-1 rounded-xl bg-[#E8F8EE] hover:bg-[#06C755] hover:text-white text-[#058F3D] border border-[#A6E6BE] text-xs font-black flex items-center gap-1 transition"
                            >
                              <Send className="w-3 h-3" /> 一鍵 LINE 催交聯絡簿 ({todayUnsubmittedContactList.length} 人)
                            </button>
                          </div>
                        )}
                        <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto pr-1">
                          {todayUnsubmittedContactList.map(student => (
                            isScreenLocked ? (
                              <span key={student.id} className="inline-flex items-center px-2.5 py-0.5 rounded-xl bg-[#F7EDED] border border-[#A8585E]/70 text-[#7A4449] text-xs font-black">
                                {student.number}號 {student.name}
                              </span>
                            ) : (
                              <button
                                key={student.id}
                                onClick={() => handleQuickSubmitContact(student)}
                                title="點擊直接標記聯絡簿已繳交"
                                className="inline-flex items-center px-2.5 py-0.5 rounded-xl bg-[#F7EDED] hover:bg-[#738A75] hover:text-[#FFFFFF] hover:border-[#738A75] border border-[#A8585E]/70 text-[#7A4449] text-xs font-black transition shadow-sm"
                              >
                                {student.number}號 {student.name}
                              </button>
                            )
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                )}

                {/* 頁籤 3：班級各項待繳交追蹤（僅作業與收件顯示） */}
                {isCollectionScope && focusTab === 'collect' && (
                  activeCollections.length === 0 ? (
                    <div className="text-xs font-bold text-slate-400">目前沒有進行中的收件項目（老師解鎖後可切到「📋 作業／收件」新增）</div>
                  ) : (
                    <div className="space-y-2">
                      {!isScreenLocked && (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-slate-500">
                            同一位學生若有多項缺交，按右側按鈕會自動合併為 1 則 LINE 通知（每人只扣 1 則額度）。
                          </span>
                          <button
                            type="button"
                            onClick={() => openLineMissingModal('ALL')}
                            className="px-3 py-1 rounded-xl bg-[#06C755] hover:bg-[#05B34C] text-white text-xs font-black flex items-center gap-1 shadow-sm transition shrink-0"
                          >
                            <Send className="w-3 h-3" /> 一鍵 LINE 合併催交全部缺交
                          </button>
                        </div>
                      )}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        {activeCollections.map(col => {
                          const submittedSet = new Set(ensureArray(col.submitted).map(String));
                          const unsubList = students.filter(s => !submittedSet.has(String(s.number)));
                          return (
                            <div key={col.id} className="bg-[#F7F9FA] rounded-xl p-2 border border-[#D4DFE7]">
                              <div className="flex items-center justify-between gap-2 mb-1">
                                <span className="text-xs font-black text-[#2D3D4A]">📌 {col.title}</span>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-black leading-none ${unsubList.length === 0 ? 'bg-[#DCE3DC] text-[#4F6151]' : 'bg-[#F7EDED] text-[#A8585E]'}`}>
                                    {unsubList.length === 0 ? '已全數收齊 🎉' : `尚缺 ${unsubList.length} 人`}
                                  </span>
                                  {!isScreenLocked && unsubList.length > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => openLineMissingModal(col.id)}
                                      title="僅催交此項（進入後仍可再勾選其他缺交項合併）"
                                      className="px-2 py-0.5 rounded-md bg-[#E8F8EE] hover:bg-[#06C755] hover:text-white border border-[#A6E6BE] text-[#058F3D] text-[10px] font-black transition leading-none flex items-center gap-0.5"
                                    >
                                      <Send className="w-2.5 h-2.5" /> 催交
                                    </button>
                                  )}
                                  {!isScreenLocked && (
                                    <button
                                      type="button"
                                      onClick={() => handleQuickArchiveCollection(col)}
                                      className="px-2 py-0.5 rounded-md bg-white border border-slate-200 hover:bg-[#5C7488] hover:text-white text-[#5B656E] text-[10px] font-black transition leading-none"
                                    >
                                      歸檔
                                    </button>
                                  )}
                                </div>
                              </div>
                              {unsubList.length > 0 && (
                                <div className="flex flex-wrap gap-1">
                                  {unsubList.map(stu => (
                                    isScreenLocked ? (
                                      <span key={stu.id} className="px-2 py-0.5 rounded-lg bg-[#F7EDED] border border-[#A8585E]/70 text-[#7A4449] text-xs font-black leading-none">
                                        {stu.number}號 {stu.name}
                                      </span>
                                    ) : (
                                      <button
                                        key={stu.id}
                                        type="button"
                                        onClick={() => handleQuickSubmitCollection(col.id, stu)}
                                        title="點擊直接標記已繳交並消掉"
                                        className="px-2 py-0.5 rounded-lg bg-[#F7EDED] hover:bg-[#5C7488] hover:text-[#FFFFFF] hover:border-[#5C7488] border border-[#A8585E]/70 text-[#7A4449] text-xs font-black leading-none transition shadow-sm cursor-pointer active:scale-95"
                                      >
                                        {stu.number}號 {stu.name}
                                      </button>
                                    )
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )
                )}

                {/* 頁籤 4：榮譽盾牌榜（僅早自習點名顯示） */}
                {!isCollectionScope && focusTab === 'shield' && (
                  shieldHoldersList.length === 0 ? (
                    <div className="text-xs font-bold text-[#5B656E]">⭐ 集滿連續 3 天準時即可獲得 🛡️ 盾牌！</div>
                  ) : (
                    <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto pr-1">
                      {shieldHoldersList.map(({ student, shields, usedToday }) => {
                        const pillBody = (
                          <>
                            <span>{student.number}號 {student.name}</span>
                            <span className={`px-1.5 py-0.5 rounded-md text-[10px] leading-none ${shields > 0 ? 'bg-[#5C7488] text-white' : 'bg-slate-200 text-slate-600'}`}>
                              🛡️ ×{shields}
                            </span>
                            {usedToday > 0 && (
                              <span className="px-1.5 py-0.5 rounded-md bg-[#738A75] text-white text-[10px] leading-none">
                                ✓已用{usedToday}張
                              </span>
                            )}
                          </>
                        );
                        return isScreenLocked ? (
                          <span key={student.id} className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-xl bg-[#ECEFF1] border border-[#99A8B5] text-[#2D3D4A] text-xs font-black">
                            {pillBody}
                          </span>
                        ) : (
                          <button
                            key={student.id}
                            onClick={() => setShieldTargetStudent(student)}
                            title="點擊登記使用掉盾牌（折抵任務）"
                            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-xl bg-[#ECEFF1] hover:bg-[#DFE4E8] border border-[#99A8B5] text-[#2D3D4A] text-xs font-black transition cursor-pointer"
                          >
                            {pillBody}
                          </button>
                        );
                      })}
                    </div>
                  )
                )}
              </div>
            )}
          </div>

          {/* 4. 座位點名區 */}
          <div ref={seatingSectionRef} className="scroll-mt-20 space-y-2">
            {!isTeacherView && (
              <div className="text-center py-1.5 bg-[#CCD2CC] text-[#4A544B] font-black rounded-2xl tracking-widest text-xs sm:text-sm">
                🧑‍🏫 講台 / 黑板方向
              </div>
            )}

            <div className="overflow-x-auto pb-1">
              <div className="grid gap-2 min-w-[600px]" style={{ gridTemplateColumns: `repeat(${gridCols}, minmax(0, 1fr))` }}>
                {displaySeats.map(slot => {
                  if (slot.isBlocked) {
                    return (
                      <div key={`b-${slot.idx}`} className={`rounded-2xl border-2 border-dashed border-slate-200 bg-slate-100/60 flex items-center justify-center text-xs text-slate-400 font-bold ${isCollectionScope ? 'min-h-[104px]' : 'min-h-[112px]'}`}>
                        走道
                      </div>
                    );
                  }
                  if (!slot.student) {
                    return (
                      <div key={`e-${slot.idx}`} className={`rounded-2xl border-2 border-dashed border-slate-200 bg-white/60 flex items-center justify-center text-xs text-slate-300 font-bold ${isCollectionScope ? 'min-h-[104px]' : 'min-h-[112px]'}`}>
                        空位
                      </div>
                    );
                  }
                  return renderCard(slot.student, `s-${slot.idx}`);
                })}
              </div>
            </div>

            {isTeacherView && (
              <div className="text-center py-1.5 bg-[#7A848D] text-white font-black rounded-2xl tracking-widest text-xs sm:text-sm shadow-sm">
                👩‍🏫 講台位置（老師往下看視角）
              </div>
            )}

            {unseatedStudents.length > 0 && (
              <div className="bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-sm">
                <div className="text-xs font-black text-slate-500 mb-2">尚未排入座位表的學生 ({unseatedStudents.length} 人)</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2">
                  {unseatedStudents.map(s => renderCard(s, `u-${s.number}`))}
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {/* 大屏解鎖密碼彈窗 */}
      {showUnlockModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <form onSubmit={handleUnlockSubmit} className="bg-white rounded-3xl p-6 w-full max-w-xs shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-slate-800 flex items-center gap-1.5"><Unlock className="w-4 h-4 text-[#976666]" /> 解除大屏鎖定</h3>
              <button type="button" onClick={() => setShowUnlockModal(false)} className="p-1 text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
            </div>
            <div className="space-y-2 text-sm">
              <input
                type="password"
                autoFocus
                required
                value={unlockPwd}
                onChange={e => setUnlockPwd(e.target.value)}
                placeholder="請輸入導師密碼"
                className="w-full border-2 border-slate-200 rounded-xl p-2.5 font-bold outline-none focus:border-[#7A848D]"
              />
              {unlockErr && <p className="text-xs font-bold text-[#976666]">{unlockErr}</p>}
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowUnlockModal(false)} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-600 font-bold text-xs">取消</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#976666] text-white font-black text-xs">解鎖</button>
            </div>
          </form>
        </div>
      )}

      {/* 📤 一鍵送出速報表確認彈窗 */}
      {showSpeedReportModal && (() => {
        const numMatch = String(classTitle || '').match(/\d+/);
        const cleanClassCode = numMatch ? numMatch[0] : (String(classTitle || '').replace(/班$/, '').trim() || '803');
        const finalAbsentList = Array.from(new Set([...reportLists.absent, ...speedReportLateAsAbsent])).sort((a, b) => Number(a) - Number(b));
        const formatSeatList = (arr) => (arr.length > 0 ? arr.map(n => `${n}號`).join('、') : '無');

        return (
          <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl p-6 w-full max-w-md shadow-2xl space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-black text-slate-800">📤 確認送出 {cleanClassCode} 班速報表</h3>
                <button type="button" onClick={() => setShowSpeedReportModal(false)} className="p-1 text-slate-400 hover:text-slate-600">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="text-xs font-bold text-slate-500">日期：{selectedDate}</div>

              {lateNotArrivedList.length > 0 && (
                <div className="bg-[#FFF8E1] border-2 border-[#E0A83B] rounded-2xl p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-[#9A6700]">
                      ⏳ 以下 {lateNotArrivedList.length} 位標記遲到但尚未到校，是否於本次速報表列入「缺曠」？
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {lateNotArrivedList.map(stu => {
                      const checked = speedReportLateAsAbsent.includes(stu.number);
                      return (
                        <label
                          key={stu.id}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-black border cursor-pointer transition ${
                            checked ? 'bg-[#8C533E] text-white border-[#8C533E]' : 'bg-white text-slate-600 border-slate-300'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {
                              setSpeedReportLateAsAbsent(prev =>
                                prev.includes(stu.number) ? prev.filter(n => n !== stu.number) : [...prev, stu.number]
                              );
                            }}
                            className="accent-white"
                          />
                          {stu.number}號 {stu.name}
                        </label>
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-bold text-[#8C7444]">
                    <span>（僅影響本次送出的速報表，不會更動座位表「遲到」狀態）</span>
                    <button
                      type="button"
                      onClick={() => setSpeedReportLateAsAbsent(prev => prev.length === lateNotArrivedList.length ? [] : lateNotArrivedList.map(s => s.number))}
                      className="underline font-black text-[#9A6700] shrink-0 ml-2"
                    >
                      {speedReportLateAsAbsent.length === lateNotArrivedList.length ? '全不選' : '全選'}
                    </button>
                  </div>
                </div>
              )}

              <div className="bg-slate-50 rounded-2xl p-3.5 border border-slate-200 space-y-1.5 text-sm font-bold text-slate-700">
                <div>🤒 病假：<span className="text-slate-900">{formatSeatList(reportLists.sick)}</span></div>
                <div>📝 事假：<span className="text-slate-900">{formatSeatList(reportLists.personal)}</span></div>
                <div>🏛️ 公假：<span className="text-slate-900">{formatSeatList(reportLists.official)}</span></div>
                <div>🚨 缺曠：<span className="text-[#8C533E] font-black">{formatSeatList(finalAbsentList)}</span></div>
              </div>

              {lateNotArrivedList.length > 0 && (
                <label className={`flex items-center justify-between gap-2 p-3 rounded-2xl border text-xs font-black cursor-pointer ${
                  lineConfig?.gasUrl ? 'bg-[#E8F8EE] border-[#A6E6BE] text-[#057A35]' : 'bg-slate-50 border-slate-200 text-slate-400'
                }`}>
                  <span className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      disabled={!lineConfig?.gasUrl}
                      checked={Boolean(lineConfig?.gasUrl && notifyLineOnSpeedReport)}
                      onChange={e => setNotifyLineOnSpeedReport(e.target.checked)}
                      className="w-4 h-4 accent-[#06C755]"
                    />
                    <span>
                      💬 同時透過本班 LINE 官方帳號通知這 {lateNotArrivedList.length} 位未到校家長
                      {!lineConfig?.gasUrl && '（請先於「LINE 通知」設定本班網址）'}
                    </span>
                  </span>
                </label>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button type="button" onClick={() => setShowSpeedReportModal(false)} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-600 font-bold text-sm">取消</button>
                <button type="button" onClick={executeSubmitSpeedReport} className="px-5 py-2 rounded-xl bg-[#5B7C99] hover:bg-[#4A6882] text-white font-black text-sm shadow-sm">
                  確定送出速報表
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* 💬 各班獨立 LINE 官方帳號通知（早自習點名顯示未到校；作業與收件顯示缺交催交） */}
      {showLineModal && !isScreenLocked && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 w-full max-w-xl max-h-[90vh] overflow-y-auto shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-slate-800 flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-[#06C755] text-white flex items-center justify-center"><Send className="w-4 h-4" /></span>
                【{classTitle}】{isCollectionScope ? 'LINE 缺交合併催交' : 'LINE 未到校通知'}
              </h3>
              <button type="button" onClick={() => setShowLineModal(false)} className="p-1 text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
            </div>

            <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-2xl">
              {!isCollectionScope ? (
                <button
                  type="button"
                  onClick={() => setLineModalTab('notify')}
                  className={`py-2 rounded-xl text-xs font-black transition ${lineModalTab === 'notify' ? 'bg-white text-[#058F3D] shadow-sm' : 'text-slate-500'}`}
                >
                  📤 未到校 ({lateNotArrivedList.length})
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    if (selectedMissingColIds.length === 0 && !includeMissingContactInLine) {
                      openLineMissingModal('ALL');
                    } else {
                      setLineModalTab('missing');
                    }
                  }}
                  className={`py-2 rounded-xl text-xs font-black transition ${lineModalTab === 'missing' ? 'bg-white text-[#058F3D] shadow-sm' : 'text-slate-500'}`}
                >
                  📋 缺交催交 ({incompleteMissingItemCount})
                </button>
              )}
              <button
                type="button"
                onClick={() => setLineModalTab('settings')}
                className={`py-2 rounded-xl text-xs font-black transition ${lineModalTab === 'settings' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500'}`}
              >
                ⚙️ 本班設定 {lineConfig?.gasUrl ? '✅' : ''}
              </button>
            </div>

            {lineModalTab === 'notify' ? (
              <div className="space-y-3">
                {lateNotArrivedList.length === 0 ? (
                  <div className="bg-[#EEF2EE] border border-[#CCD2CC] rounded-2xl p-4 text-center text-xs font-black text-[#4F6151]">
                    🎉 目前沒有「遲到尚未到校」的同學，無須發送未到校通知！
                  </div>
                ) : (
                  <>
                    <div className="bg-[#F5ECEC] border border-[#C09D9B] rounded-2xl p-3 space-y-2">
                      <div className="text-xs font-black text-[#835555]">
                        ⏳ 目前尚未到校（遲到中）名單（{lateNotArrivedList.length} 人）：
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {lateNotArrivedList.map(stu => (
                          <span key={stu.id} className="px-2.5 py-1 rounded-xl bg-white border border-[#C09D9B] text-xs font-black text-[#6D4444]">
                            {stu.number}號 {stu.name}
                          </span>
                        ))}
                      </div>
                    </div>

                    {!lineConfig?.gasUrl && (
                      <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3 text-xs font-bold text-amber-800 flex items-center justify-between gap-2">
                        <span>⚠️ 本班尚未貼上 LINE 官方帳號 GAS 網址，您可先複製文案或前往設定。</span>
                        <button
                          type="button"
                          onClick={() => setLineModalTab('settings')}
                          className="px-2.5 py-1 rounded-lg bg-amber-600 text-white font-black text-[11px] shrink-0"
                        >
                          去設定
                        </button>
                      </div>
                    )}

                    <div className="flex flex-wrap justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={handleCopyLineSummaryText}
                        className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-black text-xs flex items-center gap-1"
                      >
                        <Copy className="w-3.5 h-3.5" /> 複製通知文案
                      </button>
                      <button
                        type="button"
                        disabled={!lineConfig?.gasUrl || lineSending}
                        onClick={async () => {
                          const ok = await sendLineNotifications(
                            lateNotArrivedList.map(s => ({
                              type: 'not_arrived',
                              studentNumber: s.number,
                              studentName: s.name,
                              parentLineId: s.parentLineId || '',
                              time: timeHM
                            })),
                            false
                          );
                          if (ok) setShowLineModal(false);
                        }}
                        className={`px-5 py-2 rounded-xl font-black text-xs text-white flex items-center gap-1.5 shadow-sm transition ${
                          !lineConfig?.gasUrl || lineSending
                            ? 'bg-slate-300 cursor-not-allowed'
                            : 'bg-[#06C755] hover:bg-[#05B34C]'
                        }`}
                      >
                        <Send className="w-3.5 h-3.5" />
                        {lineSending ? '發送中...' : `一鍵 LINE 通知家長 (${lateNotArrivedList.length} 人)`}
                      </button>
                    </div>
                  </>
                )}
              </div>
            ) : lineModalTab === 'missing' ? (
              <div className="space-y-3">
                {/* 1. 勾選要合併催交的項目 */}
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-slate-700">1. 勾選要合併催交的缺交項目：</span>
                    <button
                      type="button"
                      onClick={() => openLineMissingModal('ALL')}
                      className="text-[11px] font-black text-[#058F3D] underline"
                    >
                      全部勾選合併
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {!todayRecord.noContactBook && (
                      <label className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-black border cursor-pointer transition ${
                        includeMissingContactInLine
                          ? 'bg-[#738A75] text-white border-[#738A75]'
                          : 'bg-white text-[#4F6151] border-[#CCD2CC] hover:bg-[#EEF2EE]'
                      }`}>
                        <input
                          type="checkbox"
                          checked={includeMissingContactInLine}
                          onChange={handleToggleMissingContact}
                          className="accent-white"
                        />
                        <span>📓 今日聯絡簿（未交 {todayUnsubmittedContactList.length} 人）</span>
                      </label>
                    )}
                    {activeCollections.map(col => {
                      const subSet = new Set(ensureArray(col.submitted).map(String));
                      const unsubCnt = students.filter(s => !subSet.has(String(s.number))).length;
                      const checked = selectedMissingColIds.includes(col.id);
                      return (
                        <label
                          key={col.id}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-black border cursor-pointer transition ${
                            checked
                              ? 'bg-[#5C7488] text-white border-[#5C7488]'
                              : 'bg-white text-[#3F5364] border-[#C5D0DA] hover:bg-[#EDF1F4]'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => handleToggleMissingCol(col.id)}
                            className="accent-white"
                          />
                          <span>📋 {col.title}（未交 {unsubCnt} 人）</span>
                        </label>
                      );
                    })}
                    {todayRecord.noContactBook && activeCollections.length === 0 && (
                      <span className="text-xs font-bold text-slate-400">
                        目前沒有進行中的收件項目（今日聯絡簿已設為免收）。
                      </span>
                    )}
                  </div>
                </div>

                {/* 2. 已綁定家長名單檢視（整合 GAS 試算表與通訊錄） */}
                <div className="bg-[#F4F8FB] border border-[#D4DFE7] rounded-2xl px-3 py-2.5 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-black text-[#3F5364]">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span>
                        👤 已綁定 LINE 家長：{boundParentStats.boundStudents.length} / {students.length} 人
                      </span>
                      {gasBoundInfo.syncedAt && (
                        <span className="px-1.5 py-0.5 rounded bg-white border border-[#D4DFE7] text-[10px] font-bold text-slate-500">
                          GAS {gasBoundInfo.syncedAt} 同步
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={gasBoundSyncing || !(lineConfig?.gasUrl || '').trim()}
                        onClick={() => syncBoundParentsFromGas(false)}
                        className="px-2 py-0.5 rounded-lg bg-white hover:bg-[#E8F8EE] border border-[#C5D0DA] text-[11px] font-black text-[#3F5364] hover:text-[#057A35] flex items-center gap-1 disabled:opacity-40 transition"
                      >
                        <RefreshCw className={`w-3 h-3 ${gasBoundSyncing ? 'animate-spin' : ''}`} />
                        {gasBoundSyncing ? '同步中...' : '同步 GAS 名單'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowBoundListInLineModal(v => !v)}
                        className="text-[11px] underline text-[#5C7488]"
                      >
                        {showBoundListInLineModal ? '收合名單 ▴' : '查看名單 ▾'}
                      </button>
                    </div>
                  </div>
                  {gasBoundError && (
                    <p className="text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-2.5 py-1.5">
                      ⚠️ {gasBoundError}（不影響送出，若 GAS 的 doPost 已能抓試算表座號，仍可直接勾選送出。）
                    </p>
                  )}
                  {!gasBoundError && !boundParentStats.hasAnyBindingInfo && (
                    <p className="text-[11px] font-bold text-slate-500">
                      ℹ️ 尚未從 GAS 抓到綁定名單，也未在通訊錄填入 LINE ID。若家長已在 LINE 官方帳號綁好，請點右側「同步 GAS 名單」（須於 Code.gs 補上 doGet 函式並重新部署新版本）；仍可直接勾選送出。
                    </p>
                  )}
                  {showBoundListInLineModal && (
                    <div className="space-y-1.5 pt-1.5 border-t border-[#D4DFE7] max-h-28 overflow-y-auto">
                      {boundParentStats.boundStudents.length === 0 ? (
                        <span className="text-[11px] font-bold text-slate-400">
                          目前尚未讀取到已綁定家長（請確認已加入 doGet 查詢函式並點「同步 GAS 名單」）。
                        </span>
                      ) : (
                        <>
                          <div className="flex flex-wrap gap-1">
                            {boundParentStats.boundStudents.map(s => {
                              const cnt = Number(gasBoundInfo.counts?.[String(s.number)]) || 0;
                              return (
                                <span key={s.id} className="px-2 py-0.5 rounded-lg bg-[#E8F8EE] border border-[#A6E6BE] text-[#057A35] text-[11px] font-black">
                                  ✅ {s.number}號 {s.name}{cnt > 1 ? ` (×${cnt})` : ''}
                                </span>
                              );
                            })}
                          </div>
                          {boundParentStats.unboundStudents.length > 0 && (
                            <div className="text-[10px] font-bold text-slate-500">
                              尚未綁定（{boundParentStats.unboundStudents.length} 人）：
                              {boundParentStats.unboundStudents.map(s => `${s.number}號${s.name}`).join('、')}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>

                {/* 3. 勾選缺交學生 */}
                <div className="bg-white border border-slate-200 rounded-2xl p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-black text-slate-700">
                      2. 勾選要通知的缺交學生（共 {missingByStudentList.length} 人缺交）：
                    </span>
                    {missingByStudentList.length > 0 && (
                      <div className="flex items-center gap-2 text-[11px] font-black">
                        <button
                          type="button"
                          onClick={() => setSelectedMissingStudentNums(missingByStudentList.map(e => e.student.number))}
                          className="text-[#5C7488] underline"
                        >
                          全選
                        </button>
                        {boundParentStats.hasAnyBindingInfo && (
                          <button
                            type="button"
                            onClick={() => setSelectedMissingStudentNums(missingByStudentList.filter(e => e.isBound).map(e => e.student.number))}
                            className="text-[#058F3D] underline"
                          >
                            只選已綁定
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setSelectedMissingStudentNums([])}
                          className="text-slate-500 underline"
                        >
                          全不選
                        </button>
                      </div>
                    )}
                  </div>

                  {missingByStudentList.length === 0 ? (
                    <div className="bg-[#EEF2EE] rounded-xl p-3 text-center text-xs font-black text-[#4F6151]">
                      🎉 所勾選的項目目前全數收齊（或尚未勾選項目）！
                    </div>
                  ) : (
                    <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                      {missingByStudentList.map(({ student, items, isBound }) => {
                        const checked = selectedMissingStudentNums.includes(student.number);
                        return (
                          <label
                            key={student.id}
                            className={`flex items-start justify-between gap-2 p-2 rounded-xl border text-xs cursor-pointer transition ${
                              checked ? 'bg-[#E8F8EE]/70 border-[#06C755]' : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            <span className="flex items-start gap-2 min-w-0">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => {
                                  setSelectedMissingStudentNums(prev =>
                                    prev.includes(student.number)
                                      ? prev.filter(n => n !== student.number)
                                      : [...prev, student.number]
                                  );
                                }}
                                className="mt-0.5 accent-[#06C755]"
                              />
                              <span className="min-w-0">
                                <span className="font-black text-slate-800">
                                  {student.number}號 {student.name}
                                </span>
                                {boundParentStats.hasAnyBindingInfo && (
                                  <span className={`ml-1.5 px-1.5 py-0.5 rounded text-[10px] font-black ${
                                    isBound ? 'bg-[#E8F8EE] text-[#057A35]' : 'bg-amber-100 text-amber-800'
                                  }`}>
                                    {isBound ? '已綁定' : '未綁定'}
                                  </span>
                                )}
                                <div className="text-[11px] font-bold text-[#835555] mt-0.5 break-words">
                                  缺交（{items.length} 項合併 1 則）：{items.join('、')}
                                </div>
                              </span>
                            </span>
                            <span className="px-1.5 py-0.5 rounded-md bg-white border border-slate-200 text-[10px] font-black text-slate-500 shrink-0">
                              扣 1 則
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* 4. 結尾語與訊息／額度預覽 */}
                <div className="space-y-2">
                  <label className="block text-xs">
                    <span className="font-black text-slate-700">訊息結尾提醒語（可自由修改）：</span>
                    <input
                      type="text"
                      value={customMissingFooter}
                      onChange={e => setCustomMissingFooter(e.target.value)}
                      className="mt-1 w-full border-2 border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold outline-none focus:border-[#06C755]"
                    />
                  </label>

                  {selectedMissingEntries.length > 0 && (
                    <div className="bg-[#FAF8F5] border border-[#DBD2C9] rounded-2xl p-3 space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-black">
                        <span className="text-slate-700">👀 推播訊息預覽（範例：{selectedMissingEntries[0].student.number}號 {selectedMissingEntries[0].student.name}）</span>
                        <span className="px-2 py-0.5 rounded-full bg-[#06C755] text-white text-[11px]">
                          預計扣除 {selectedMissingEntries.length} 則額度
                        </span>
                      </div>
                      <pre className="text-[11px] font-bold text-slate-700 whitespace-pre-wrap leading-relaxed bg-white p-2.5 rounded-xl border border-slate-200 font-sans">
                        {buildMissingLineMessage(selectedMissingEntries[0].student, selectedMissingEntries[0].items)}
                      </pre>
                    </div>
                  )}
                </div>

                {!lineConfig?.gasUrl && (
                  <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3 text-xs font-bold text-amber-800 flex items-center justify-between gap-2">
                    <span>⚠️ 本班尚未設定 GAS 網址，您可先複製文案或前往設定。</span>
                    <button
                      type="button"
                      onClick={() => setLineModalTab('settings')}
                      className="px-2.5 py-1 rounded-lg bg-amber-600 text-white font-black text-[11px] shrink-0"
                    >
                      去設定
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap justify-between items-center gap-2 pt-1">
                  <span className="text-xs font-black text-slate-600">
                    共選取 <span className="text-[#058F3D] text-sm">{selectedMissingEntries.length}</span> 位學生・將扣除 <span className="text-[#058F3D] text-sm">{selectedMissingEntries.length}</span> 則額度
                  </span>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleCopyMissingSummaryText}
                      className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-black text-xs flex items-center gap-1"
                    >
                      <Copy className="w-3.5 h-3.5" /> 複製催交文案
                    </button>
                    <button
                      type="button"
                      disabled={!lineConfig?.gasUrl || lineSending || selectedMissingEntries.length === 0}
                      onClick={async () => {
                        const payload = selectedMissingEntries.map(({ student, items }) => ({
                          type: 'missing_items',
                          studentNumber: student.number,
                          studentName: student.name,
                          parentLineId: student.parentLineId || '',
                          missingItems: items,
                          message: buildMissingLineMessage(student, items),
                          time: timeHM
                        }));
                        const ok = await sendLineNotifications(payload, false);
                        if (ok) setShowLineModal(false);
                      }}
                      className={`px-5 py-2 rounded-xl font-black text-xs text-white flex items-center gap-1.5 shadow-sm transition ${
                        !lineConfig?.gasUrl || lineSending || selectedMissingEntries.length === 0
                          ? 'bg-slate-300 cursor-not-allowed'
                          : 'bg-[#06C755] hover:bg-[#05B34C]'
                      }`}
                    >
                      <Send className="w-3.5 h-3.5" />
                      {lineSending ? '發送中...' : `確認送出（扣 ${selectedMissingEntries.length} 則）`}
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSaveLineConfig} className="space-y-3">
                <div className="text-xs font-bold text-slate-600 bg-slate-50 p-3 rounded-2xl border border-slate-200 space-y-1">
                  <div>💡 每位老師可各自貼上自己的 Google Apps Script（GAS）Web App 網址，系統會獨立儲存在【{classTitle}】，完全不與其他班級共用或干擾。</div>
                </div>
                <label className="block text-xs">
                  <span className="font-black text-slate-700">本班 LINE 官方帳號 GAS Web App 網址</span>
                  <input
                    type="url"
                    value={lineDraftUrl}
                    onChange={e => setLineDraftUrl(e.target.value)}
                    placeholder="https://script.google.com/macros/s/....../exec"
                    className="mt-1.5 w-full border-2 border-slate-200 rounded-xl p-2.5 text-xs font-bold outline-none focus:border-[#06C755]"
                  />
                </label>
                <label className="flex items-center gap-2 text-xs font-black text-slate-700 bg-[#E8F8EE] border border-[#A6E6BE] p-3 rounded-xl cursor-pointer">
                  <input
                    type="checkbox"
                    checked={lineDraftAutoArrive}
                    onChange={e => setLineDraftAutoArrive(e.target.checked)}
                    className="w-4 h-4 accent-[#06C755]"
                  />
                  <span>✅ 學生自助報到「已到校」時，自動透過本班 LINE 通知家長孩子已安全到校</span>
                </label>
                <div className="flex justify-end gap-2 pt-1">
                  <button type="button" onClick={() => setShowLineModal(false)} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-600 font-bold text-xs">取消</button>
                  <button type="submit" className="px-5 py-2 rounded-xl bg-[#06C755] hover:bg-[#05B34C] text-white font-black text-xs shadow-sm">
                    儲存本班設定
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* 學生自助遲到兩段式報到確認彈窗 */}
      {studentSelfLateTarget && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 w-full max-w-sm shadow-2xl space-y-4 text-center">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-[#F5ECEC] text-[#976666] flex items-center justify-center text-2xl">
              {studentSelfLateTarget.step === 'arrived' ? '✅' : '⏰'}
            </div>
            <div className="space-y-1">
              <h3 className="text-lg font-black text-slate-800">
                {studentSelfLateTarget.student.number}號 {studentSelfLateTarget.student.name}
                {studentSelfLateTarget.step === 'arrived' ? ' 遲到到校報到' : ' 登記遲到'}
              </h3>
              {studentSelfLateTarget.step === 'arrived' ? (
                <p className="text-sm font-bold text-slate-500">
                  現在時間 <span className="font-mono font-black text-[#4F6151] text-base">{timeHM}</span>，確定登記已到校時間嗎？
                </p>
              ) : (
                <p className="text-sm font-bold text-slate-500">
                  確定先註記為「遲到（尚未到校）」嗎？（進教室後再點一次可記錄到校時間）
                </p>
              )}
              <p className="text-xs font-bold text-slate-400">（登記後僅老師登入可修改或取消）</p>
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setStudentSelfLateTarget(null)}
                className="flex-1 py-2.5 rounded-xl bg-slate-100 text-slate-600 font-bold text-sm"
              >
                按錯了，取消
              </button>
              <button
                type="button"
                onClick={handleConfirmStudentSelfLate}
                className={`flex-1 py-2.5 rounded-xl text-white font-black text-sm shadow-md ${
                  studentSelfLateTarget.step === 'arrived'
                    ? 'bg-[#738A75] hover:bg-[#5F7561]'
                    : 'bg-[#976666] hover:bg-[#7F5252]'
                }`}
              >
                {studentSelfLateTarget.step === 'arrived' ? `登記 ${timeHM} 到校` : '確定登記遲到'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 請假假別與節次選擇彈窗 */}
      {leaveTypeTarget && !isScreenLocked && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 w-full max-w-sm shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-slate-800">🏥 {leaveTypeTarget.student.number}號 {leaveTypeTarget.student.name} 請假登記</h3>
              <button type="button" onClick={() => setLeaveTypeTarget(null)} className="p-1 text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
            </div>

            <div className="bg-[#F4F3F7] border border-[#D4D4DE] rounded-2xl p-3 space-y-2.5">
              <div className="text-xs font-black text-[#4A4A55]">1. 請假時段（1～8 節）</div>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => setLeaveTypeTarget(prev => ({ ...prev, leaveAllDay: true, leaveStartPeriod: 1, leaveEndPeriod: 8 }))}
                  className={`py-1.5 rounded-xl text-xs font-black border transition ${
                    leaveTypeTarget.leaveAllDay
                      ? 'bg-[#6F6F7D] text-white border-[#6F6F7D] shadow-sm'
                      : 'bg-white text-[#5B5B66] border-[#D4D4DE] hover:bg-slate-50'
                  }`}
                >
                  整天
                </button>
                <button
                  type="button"
                  onClick={() => setLeaveTypeTarget(prev => ({ ...prev, leaveAllDay: false, leaveStartPeriod: 1, leaveEndPeriod: 4 }))}
                  className={`py-1.5 rounded-xl text-xs font-black border transition ${
                    !leaveTypeTarget.leaveAllDay && Number(leaveTypeTarget.leaveStartPeriod) === 1 && Number(leaveTypeTarget.leaveEndPeriod) === 4
                      ? 'bg-[#6F6F7D] text-white border-[#6F6F7D] shadow-sm'
                      : 'bg-white text-[#5B5B66] border-[#D4D4DE] hover:bg-slate-50'
                  }`}
                >
                  上午 1-4節
                </button>
                <button
                  type="button"
                  onClick={() => setLeaveTypeTarget(prev => ({ ...prev, leaveAllDay: false, leaveStartPeriod: 5, leaveEndPeriod: 8 }))}
                  className={`py-1.5 rounded-xl text-xs font-black border transition ${
                    !leaveTypeTarget.leaveAllDay && Number(leaveTypeTarget.leaveStartPeriod) === 5 && Number(leaveTypeTarget.leaveEndPeriod) === 8
                      ? 'bg-[#6F6F7D] text-white border-[#6F6F7D] shadow-sm'
                      : 'bg-white text-[#5B5B66] border-[#D4D4DE] hover:bg-slate-50'
                  }`}
                >
                  下午 5-8節
                </button>
              </div>
              <div className="flex items-center justify-between gap-2 bg-white rounded-xl px-2.5 py-1.5 border border-[#D4D4DE] text-xs font-black text-slate-700">
                <span className="text-slate-500 shrink-0">自訂節次：</span>
                <div className="flex items-center gap-1.5">
                  <span>第</span>
                  <select
                    value={leaveTypeTarget.leaveStartPeriod}
                    onChange={e => {
                      const start = Number(e.target.value);
                      setLeaveTypeTarget(prev => ({
                        ...prev,
                        leaveAllDay: false,
                        leaveStartPeriod: start,
                        leaveEndPeriod: Math.max(start, Number(prev.leaveEndPeriod) || start)
                      }));
                    }}
                    className="border border-slate-300 rounded-lg px-1.5 py-0.5 font-black text-[#4A4A55] bg-slate-50 outline-none"
                  >
                    {PERIOD_NUMBERS.map(n => <option key={n} value={n}>{n}</option>)}
                  </select>
                  <span>節 ～ 第</span>
                  <select
                    value={leaveTypeTarget.leaveEndPeriod}
                    onChange={e => {
                      const end = Number(e.target.value);
                      setLeaveTypeTarget(prev => ({
                        ...prev,
                        leaveAllDay: false,
                        leaveStartPeriod: Math.min(Number(prev.leaveStartPeriod) || 1, end),
                        leaveEndPeriod: end
                      }));
                    }}
                    className="border border-slate-300 rounded-lg px-1.5 py-0.5 font-black text-[#4A4A55] bg-slate-50 outline-none"
                  >
                    {PERIOD_NUMBERS.map(n => <option key={n} value={n}>{n}</option>)}
                  </select>
                  <span>節</span>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-black text-slate-600">
                2. 點選假別完成登記（目前：
                <span className="text-[#6F6F7D]">
                  {leaveTypeTarget.leaveAllDay
                    ? '整天'
                    : Number(leaveTypeTarget.leaveStartPeriod) === Number(leaveTypeTarget.leaveEndPeriod)
                    ? `第${leaveTypeTarget.leaveStartPeriod}節`
                    : `第${leaveTypeTarget.leaveStartPeriod}～${leaveTypeTarget.leaveEndPeriod}節`}
                </span>
                ）
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                {LEAVE_TYPES.map(lt => (
                  <button
                    key={lt.id}
                    type="button"
                    onClick={() => handleSelectLeaveType(leaveTypeTarget.student, lt.id, leaveTypeTarget)}
                    className="py-3 px-2 rounded-2xl bg-[#EFEFF2] hover:bg-[#8A8A96] hover:text-white border-2 border-[#C6C6D0] text-[#4A4A55] font-black text-sm transition shadow-sm"
                  >
                    {lt.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex justify-end pt-1">
              <button type="button" onClick={() => setLeaveTypeTarget(null)} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-600 font-bold text-xs">取消</button>
            </div>
          </div>
        </div>
      )}

      {/* 遲到學生二次點擊後續處理彈窗 */}
      {lateFollowUpTarget && !isScreenLocked && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 w-full max-w-sm shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-slate-800">⏰ {lateFollowUpTarget.student.number}號 {lateFollowUpTarget.student.name}</h3>
              <button type="button" onClick={() => setLateFollowUpTarget(null)} className="p-1 text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
            </div>
            <p className="text-xs font-bold text-slate-500">該生目前已註記為遲到，請選擇後續狀態（若同學剛進教室，可直接登記到校時間）：</p>
            <div className="bg-[#EEF2EE] border border-[#CCD2CC] rounded-2xl p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black text-[#4F6151]">到校時間：</span>
                <input type="time" value={lateFollowUpTarget.customTime} onChange={e => setLateFollowUpTarget(prev => ({ ...prev, customTime: e.target.value }))} className="bg-white border border-[#A9B7AA] rounded-xl px-2.5 py-1 text-sm font-black text-slate-800 outline-none" />
              </div>
              <button type="button" onClick={() => handleLateFollowUpAction('arrived')} className="w-full py-2.5 rounded-xl bg-[#738A75] hover:bg-[#5F7561] text-white font-black text-sm shadow-sm transition">
                ✅ 同學已到校（登記 {lateFollowUpTarget.customTime || timeHM} 到校）
              </button>
              {lineConfig?.gasUrl && (
                <label className="flex items-center gap-2 text-xs font-black text-[#057A35] pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={notifyLineOnArrive}
                    onChange={e => setNotifyLineOnArrive(e.target.checked)}
                    className="w-4 h-4 accent-[#06C755]"
                  />
                  <span>💬 同時透過本班 LINE 官方帳號通知家長已到校</span>
                </label>
              )}
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-black text-slate-500">或改為有告知請假：</span>
                <div className="flex items-center gap-1 text-[11px] font-black text-slate-600">
                  <button
                    type="button"
                    onClick={() => setLateFollowUpTarget(prev => ({ ...prev, leaveAllDay: true, leaveStartPeriod: 1, leaveEndPeriod: 8 }))}
                    className={`px-2 py-0.5 rounded-lg border ${lateFollowUpTarget.leaveAllDay !== false ? 'bg-[#6F6F7D] text-white border-[#6F6F7D]' : 'bg-white border-slate-300'}`}
                  >
                    整天
                  </button>
                  <select
                    value={lateFollowUpTarget.leaveStartPeriod || 1}
                    onChange={e => {
                      const s = Number(e.target.value);
                      setLateFollowUpTarget(prev => ({ ...prev, leaveAllDay: false, leaveStartPeriod: s, leaveEndPeriod: Math.max(s, Number(prev.leaveEndPeriod) || s) }));
                    }}
                    className="border border-slate-300 rounded-md px-1 py-0.5 bg-white text-[11px]"
                  >
                    {PERIOD_NUMBERS.map(n => <option key={n} value={n}>{n}節</option>)}
                  </select>
                  <span>~</span>
                  <select
                    value={lateFollowUpTarget.leaveEndPeriod || 8}
                    onChange={e => {
                      const end = Number(e.target.value);
                      setLateFollowUpTarget(prev => ({ ...prev, leaveAllDay: false, leaveStartPeriod: Math.min(Number(prev.leaveStartPeriod) || 1, end), leaveEndPeriod: end }));
                    }}
                    className="border border-slate-300 rounded-md px-1 py-0.5 bg-white text-[11px]"
                  >
                    {PERIOD_NUMBERS.map(n => <option key={n} value={n}>{n}節</option>)}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {LEAVE_TYPES.map(lt => (
                  <button key={lt.id} type="button" onClick={() => handleLateFollowUpAction('leave', lt.id)} className="py-2 px-2 rounded-xl bg-[#EFEFF2] hover:bg-[#8A8A96] hover:text-white text-[#5B5B66] border border-[#C6C6D0] font-black text-xs transition">{lt.label}</button>
                ))}
              </div>
              <button type="button" onClick={() => handleLateFollowUpAction('truant')} className="w-full py-2 px-3 rounded-xl bg-[#F3EAE4] hover:bg-[#E8DBD2] text-[#7A4633] border border-[#C9B3A5] font-black text-xs transition">🚨 改為曠課（未告知）</button>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <button type="button" onClick={() => handleLateFollowUpAction('ontime')} className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-xs">✨ 按錯了，恢復準時</button>
              <button type="button" onClick={() => setLateFollowUpTarget(null)} className="px-4 py-1.5 rounded-xl bg-slate-800 text-white font-bold text-xs">關閉</button>
            </div>
          </div>
        </div>
      )}

      {/* 上課時直接點擊盾牌使用／註記彈窗 */}
      {shieldTargetStudent && !isScreenLocked && (() => {
        const stu = shieldTargetStudent;
        const key = String(stu.number);
        const st = getStat(key);
        const usedToday = Number(todayRecord.students?.[key]?.usedShields) || 0;
        return (
          <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl p-6 w-full max-w-sm shadow-2xl space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-black text-slate-800">🛡️ {stu.number}號 {stu.name} 榮譽盾牌</h3>
                <button type="button" onClick={() => setShieldTargetStudent(null)} className="p-1 text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
              </div>
              <div className="bg-[#ECEFF1] rounded-2xl p-3.5 border border-[#99A8B5] flex items-center justify-around text-center">
                <div>
                  <div className="text-[11px] font-bold text-slate-500">目前剩餘盾牌</div>
                  <div className="text-xl font-black text-[#3F5364]">🛡️ ×{st.shields} 張</div>
                </div>
                <div className="w-px h-8 bg-[#CCD2D6]" />
                <div>
                  <div className="text-[11px] font-bold text-slate-500">{selectedDate} 已使用</div>
                  <div className="text-xl font-black text-[#4F6151]">{usedToday} 張</div>
                </div>
              </div>
              <div className="space-y-2">
                <button type="button" disabled={st.shields <= 0} onClick={() => handleDirectUseShield(stu)} className={`w-full py-3 rounded-xl font-black text-sm flex items-center justify-center gap-1.5 shadow-sm transition ${st.shields > 0 ? 'bg-[#5C7488] hover:bg-[#4A6072] text-white' : 'bg-slate-100 text-slate-400 cursor-not-allowed'}`}>
                  🛡️ 登記使用掉 1 張盾牌（折抵任務）
                </button>
                {usedToday > 0 && (
                  <button type="button" onClick={() => handleUndoDirectUseShield(stu)} className="w-full py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-black text-xs flex items-center justify-center gap-1 transition">
                    ↩️ 誤按復原：退回 1 張盾牌
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* 老師編輯分天「請幫老師轉達」備忘錄彈窗 */}
      {showEditMemoModal && !isScreenLocked && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <form onSubmit={handleSaveTeacherMemo} className="bg-white rounded-3xl p-6 w-full max-w-lg shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-slate-800 flex items-center gap-2"><MessageSquare className="w-5 h-5 text-[#976666]" /> 編輯「請幫老師轉達」備忘錄</h3>
              <button type="button" onClick={() => setShowEditMemoModal(false)} className="p-1 text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
            </div>
            <div className="flex items-center justify-between gap-2 bg-slate-50 p-2.5 rounded-2xl border border-slate-200">
              <span className="text-xs font-black text-slate-600">📅 指定顯示日期（分天儲存）：</span>
              <input type="date" value={memoEditDate} onChange={e => { const d = e.target.value; setMemoEditDate(d); setMemoDraft(dailyMemos[d]?.text || (d === getTodayStr() ? attendanceData?.teacherMemo?.text || '' : '')); }} className="bg-white border border-slate-300 rounded-xl px-3 py-1 text-xs font-black text-indigo-700 outline-none" />
            </div>
            <textarea rows="5" autoFocus value={memoDraft} onChange={e => setMemoDraft(e.target.value)} placeholder="輸入交代事項..." className="w-full border-2 border-slate-200 rounded-2xl p-3.5 text-sm font-bold outline-none focus:border-[#7A848D] leading-relaxed" />
            <div className="flex justify-between items-center pt-1">
              <button type="button" onClick={() => setMemoDraft('')} className="px-3.5 py-2 rounded-xl bg-rose-50 text-rose-700 font-bold text-xs hover:bg-rose-100">清空內容</button>
              <div className="flex gap-2">
                <button type="button" onClick={() => setShowEditMemoModal(false)} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-600 font-bold text-sm">取消</button>
                <button type="submit" className="px-5 py-2 rounded-xl bg-[#976666] hover:bg-[#7F5252] text-white font-black text-sm shadow-sm">儲存並同步大屏</button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* 個別學生手動微調彈窗 */}
      {editingStudent && !isScreenLocked && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <form onSubmit={handleSaveEdit} className="bg-white rounded-3xl p-6 w-full max-w-sm shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-slate-800">✏️ 修改 {editingStudent.key}號 {editingStudent.name}</h3>
              <button type="button" onClick={() => setEditingStudent(null)} className="p-1 text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <label className="block"><span className="font-bold text-slate-600">今日到校狀態</span>
                <select value={editingStudent.status} onChange={e => setEditingStudent({ ...editingStudent, status: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 p-2 font-bold">
                  <option value="ontime">準時</option>
                  <option value="late">遲到</option>
                  <option value="leave">請假（有告知）</option>
                  <option value="truant">曠課（未告知）</option>
                </select>
              </label>
              {editingStudent.status === 'leave' ? (
                <>
                  <label className="block"><span className="font-bold text-slate-600">請假假別</span>
                    <select value={editingStudent.leaveType || '事假'} onChange={e => setEditingStudent({ ...editingStudent, leaveType: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 p-2 font-bold">
                      {LEAVE_TYPES.map(lt => <option key={lt.id} value={lt.id}>{lt.id}</option>)}
                    </select>
                  </label>
                  <div className="col-span-2 bg-[#F4F3F7] border border-[#D4D4DE] rounded-xl p-2.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-slate-600">請假時段</span>
                      <label className="inline-flex items-center gap-1.5 text-xs font-black text-[#4A4A55] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editingStudent.leaveAllDay !== false}
                          onChange={e => setEditingStudent({ ...editingStudent, leaveAllDay: e.target.checked })}
                          className="w-4 h-4 accent-[#6F6F7D]"
                        />
                        <span>請整天</span>
                      </label>
                    </div>
                    {editingStudent.leaveAllDay === false && (
                      <div className="flex items-center justify-between gap-2 text-xs font-bold text-slate-700">
                        <span>起訖節次：</span>
                        <div className="flex items-center gap-1.5">
                          <span>第</span>
                          <select
                            value={editingStudent.leaveStartPeriod || 1}
                            onChange={e => {
                              const s = Number(e.target.value);
                              setEditingStudent({ ...editingStudent, leaveStartPeriod: s, leaveEndPeriod: Math.max(s, Number(editingStudent.leaveEndPeriod) || s) });
                            }}
                            className="border border-slate-300 rounded-lg px-2 py-1 bg-white font-black"
                          >
                            {PERIOD_NUMBERS.map(n => <option key={n} value={n}>{n}</option>)}
                          </select>
                          <span>節 ～ 第</span>
                          <select
                            value={editingStudent.leaveEndPeriod || 8}
                            onChange={e => {
                              const end = Number(e.target.value);
                              setEditingStudent({ ...editingStudent, leaveStartPeriod: Math.min(Number(editingStudent.leaveStartPeriod) || 1, end), leaveEndPeriod: end });
                            }}
                            className="border border-slate-300 rounded-lg px-2 py-1 bg-white font-black"
                          >
                            {PERIOD_NUMBERS.map(n => <option key={n} value={n}>{n}</option>)}
                          </select>
                          <span>節</span>
                        </div>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <label className="block"><span className="font-bold text-slate-600">到校時間（遲到用）</span>
                  <input type="time" value={editingStudent.time || ''} onChange={e => setEditingStudent({ ...editingStudent, time: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 p-2 font-bold" />
                </label>
              )}
              <label className="block"><span className="font-bold text-slate-600">累計遲到次數</span>
                <input type="number" min="0" value={editingStudent.accumulatedLate} onChange={e => setEditingStudent({ ...editingStudent, accumulatedLate: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 p-2 font-bold" />
              </label>
              <label className="block"><span className="font-bold text-slate-600">連續準時 (0~2)</span>
                <input type="number" min="0" max="2" value={editingStudent.streak} onChange={e => setEditingStudent({ ...editingStudent, streak: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 p-2 font-bold" />
              </label>
              <label className="block col-span-2"><span className="font-bold text-slate-600">榮譽盾牌 (🛡️)</span>
                <input type="number" min="0" value={editingStudent.shields} onChange={e => setEditingStudent({ ...editingStudent, shields: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 p-2 font-bold" />
              </label>
            </div>
            <label className="flex items-center gap-2 text-sm font-bold text-[#4F6151] bg-[#EEF2EE] p-2.5 rounded-xl cursor-pointer">
              <input type="checkbox" checked={editingStudent.contactBookSubmitted} onChange={e => setEditingStudent({ ...editingStudent, contactBookSubmitted: e.target.checked })} className="w-4 h-4 accent-[#738A75]" />
              📓 今日聯絡簿已繳交
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingStudent(null)} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-600 font-bold text-sm">取消</button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-indigo-600 text-white font-bold text-sm hover:bg-indigo-700">儲存修改</button>
            </div>
          </form>
        </div>
      )}

      {/* 💡 學生點擊「廣播點名」徽章詳情彈窗 */}
      {broadcastDetailModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#FFFBEB] border-2 border-[#E0A83B] rounded-3xl p-6 w-full max-w-md shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-[#9A6700]">
                💡 廣播點名：{broadcastDetailModal.student.number}號 {broadcastDetailModal.student.name}
              </h3>
              <button type="button" onClick={() => setBroadcastDetailModal(null)} className="p-1 text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
            </div>
            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {broadcastDetailModal.items.map(item => (
                <div key={item.id} className="bg-white rounded-2xl p-3.5 border border-[#F0D28A] shadow-sm space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-black bg-[#D99B26] text-white">
                      {item.department}{item.group ? `・${item.group}` : ''}
                    </span>
                    {ensureArray(item.matchReasons).length > 0 && (
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-black bg-[#F5ECEC] text-[#976666] border border-[#C09D9B]">
                        比對：{item.matchReasons.join('、')}
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-black text-slate-800 whitespace-pre-wrap leading-relaxed">{item.content}</p>
                </div>
              ))}
            </div>
            <div className="flex justify-end">
              <button type="button" onClick={() => setBroadcastDetailModal(null)} className="px-5 py-2 rounded-xl bg-[#D99B26] hover:bg-[#B8801A] text-white font-black text-sm shadow-sm">我知道了</button>
            </div>
          </div>
        </div>
      )}

      {/* 🎲 幸運抽籤互動視窗 */}
      {showDrawModal && (
        <div className="fixed inset-0 bg-slate-900/55 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#FAF8F5] rounded-3xl p-6 w-full max-w-xl shadow-2xl border-2 border-[#99A8B5] space-y-4">
            <div className="flex items-center justify-between border-b border-[#DBD2C9] pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-[#5C7488] text-white flex items-center justify-center text-xl shadow-sm">🎲</div>
                <div>
                  <h3 className="text-lg font-black text-[#3F454A]">班級幸運抽籤</h3>
                  <p className="text-xs font-bold text-[#7A848D]">
                    目前符合條件候選人：<span className="text-[#5C7488] font-black">{eligibleDrawPool.length}</span> 人（全班 {students.length} 人）
                  </p>
                </div>
              </div>
              <button type="button" disabled={isDrawing} onClick={() => setShowDrawModal(false)} className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-200/60"><X className="w-5 h-5" /></button>
            </div>

            <div className="bg-white rounded-2xl p-4 border border-[#DBD2C9] space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="text-xs font-black text-slate-600 mb-1.5">1. 篩選對象性別</div>
                  <div className="grid grid-cols-3 gap-1.5 bg-[#EFECE6] p-1 rounded-xl">
                    {[{ id: 'all', label: '全班不限' }, { id: '男', label: '👦 男生' }, { id: '女', label: '👧 女生' }].map(opt => (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={isDrawing}
                        onClick={() => setDrawGender(opt.id)}
                        className={`py-1.5 rounded-lg text-xs font-black transition ${
                          drawGender === opt.id
                            ? opt.id === '男' ? 'bg-[#5C7488] text-white shadow-sm' : opt.id === '女' ? 'bg-[#A87271] text-white shadow-sm' : 'bg-[#7A848D] text-white shadow-sm'
                            : 'text-slate-600 hover:bg-white/70'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="text-xs font-black text-slate-600 mb-1.5">2. 抽取人數</div>
                  <div className="flex items-center gap-1.5">
                    <button type="button" disabled={isDrawing} onClick={() => setDrawCount(c => Math.max(1, (Number(c) || 1) - 1))} className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 font-black text-base text-slate-700">-</button>
                    <input type="number" min="1" max={Math.max(1, eligibleDrawPool.length)} disabled={isDrawing} value={drawCount} onChange={e => setDrawCount(e.target.value)} className="w-16 text-center border-2 border-slate-200 rounded-xl py-1 text-sm font-black text-slate-800 outline-none focus:border-[#5C7488]" />
                    <button type="button" disabled={isDrawing} onClick={() => setDrawCount(c => Math.min(Math.max(1, eligibleDrawPool.length), (Number(c) || 1) + 1))} className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 font-black text-base text-slate-700">+</button>
                    <div className="flex gap-1 ml-1">
                      {[1, 2, 3, 5].map(n => (
                        <button key={n} type="button" disabled={isDrawing} onClick={() => setDrawCount(n)} className={`px-2 py-1 rounded-lg text-xs font-black border ${Number(drawCount) === n ? 'bg-[#5C7488] text-white border-[#5C7488]' : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'}`}>{n}人</button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
              <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-600">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" disabled={isDrawing} checked={drawExcludeAbsent} onChange={e => setDrawExcludeAbsent(e.target.checked)} className="w-4 h-4 accent-[#5C7488]" />
                  <span>排除今日請假／曠課同學</span>
                </label>
                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" disabled={isDrawing} checked={drawNoRepeat} onChange={e => setDrawNoRepeat(e.target.checked)} className="w-4 h-4 accent-[#5C7488]" />
                    <span>不重複抽籤（已抽 {drawnHistory.length} 人）</span>
                  </label>
                  {drawnHistory.length > 0 && (
                    <button type="button" disabled={isDrawing} onClick={() => { setDrawnHistory([]); showToast('🔄 已重置本輪已抽名單'); }} className="px-2 py-0.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-black">重置名單</button>
                  )}
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl p-5 border-2 border-dashed border-[#99A8B5] min-h-[160px] flex flex-col items-center justify-center">
              {isDrawing ? (
                <div className="w-full space-y-3 text-center">
                  <div className="text-xs font-black text-[#5C7488] animate-pulse tracking-widest">🎲 命運轉盤抽選中...</div>
                  <div className="flex flex-wrap justify-center gap-2.5">
                    {rollingPreview.map((stu, idx) => {
                      const isBoy = stu.gender === '男';
                      return (
                        <div key={`roll-${idx}-${stu.number}`} className={`px-4 py-3 rounded-2xl border-2 flex items-center gap-2 shadow-sm scale-105 transition-transform duration-75 ${isBoy ? 'bg-[#DCE5EC] border-[#5C7488] text-[#2D3D4A]' : 'bg-[#F2E2E1] border-[#A87271] text-[#523434]'}`}>
                          <span className={`px-2 py-0.5 rounded-lg text-sm font-black text-white ${isBoy ? 'bg-[#5C7488]' : 'bg-[#A87271]'}`}>{stu.number}</span>
                          <span className="text-xl font-black">{stu.name}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : drawWinners.length > 0 ? (
                <div className="w-full space-y-3 text-center">
                  <div className="text-xs font-black text-[#835555] tracking-wider">🎉 恭喜以下 {drawWinners.length} 位同學中籤！</div>
                  <div className="flex flex-wrap justify-center gap-3">
                    {drawWinners.map(stu => {
                      const isBoy = stu.gender === '男';
                      return (
                        <div key={`win-${stu.number}`} className={`px-5 py-3.5 rounded-2xl border-2 flex items-center gap-2.5 shadow-md animate-bounce ${isBoy ? 'bg-[#DCE5EC] border-[#5C7488] text-[#2D3D4A]' : 'bg-[#F2E2E1] border-[#A87271] text-[#523434]'}`}>
                          <span className={`px-2.5 py-1 rounded-xl text-base font-black text-white ${isBoy ? 'bg-[#5C7488]' : 'bg-[#A87271]'}`}>{stu.number}號</span>
                          <span className="text-2xl font-black">{stu.name}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="text-center space-y-1">
                  <div className="text-3xl">🎯</div>
                  <div className="text-sm font-black text-slate-600">設定好人數與性別後，點擊下方「開始抽籤」</div>
                  <div className="text-xs font-bold text-slate-400">中籤同學也會同步在座位表上亮起標記！</div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button type="button" disabled={isDrawing} onClick={() => setShowDrawModal(false)} className="px-4 py-2.5 rounded-xl bg-slate-200/80 hover:bg-slate-300/80 text-slate-700 font-bold text-xs sm:text-sm">
                {drawWinners.length > 0 ? '關閉（保留座位標記）' : '取消'}
              </button>
              <button
                type="button"
                disabled={isDrawing || eligibleDrawPool.length === 0}
                onClick={handleStartLuckyDraw}
                className={`px-6 py-2.5 rounded-xl font-black text-sm text-white shadow-md flex items-center gap-2 transition active:scale-95 ${
                  isDrawing || eligibleDrawPool.length === 0 ? 'bg-slate-400 cursor-not-allowed' : 'bg-gradient-to-r from-[#5C7488] to-[#976666] hover:opacity-95'
                }`}
              >
                <span>🎲</span>
                <span>{isDrawing ? '抽選中...' : drawWinners.length > 0 ? '再抽一次' : '開始抽籤'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 🔔 平日 08:15 速報表 ＆ 12:20 小當家 定時提醒彈窗（僅早自習點名顯示） */}
      {!isCollectionScope && activeReminder && (() => {
        const isQuick = activeReminder.type === 'quickReport';
        const isPreview = Boolean(activeReminder.isPreview);
        const canUnmarkQuick = !isScreenLocked && Boolean(realTodayRecord.quickReportSubmittedAt) && !realTodayRecord.quickReportSubmittedAt.startsWith('試算表') && !realTodayRecord.quickReportSubmittedAt.startsWith('表單');
        const canUnmarkLunch = !isScreenLocked && Boolean(realTodayRecord.lunchFormDoneAt) && !realTodayRecord.lunchFormDoneAt.startsWith('試算表') && !realTodayRecord.lunchFormDoneAt.startsWith('表單');
        return (
          <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[85] flex items-center justify-center p-4">
            <div className={`bg-white rounded-3xl overflow-hidden w-full max-w-md shadow-2xl border-2 ${isQuick ? 'border-[#99A8B5]' : 'border-[#E0B973]'}`}>
              <div className={`px-6 py-4 text-white flex items-start justify-between gap-3 ${isQuick ? 'bg-[#5B7C99]' : 'bg-[#C89648]'}`}>
                <div>
                  <div className="text-[11px] font-bold opacity-90 flex items-center gap-1.5">
                    <span>{isQuick ? '⏰ 平日 08:15 班務提醒' : '🍱 平日 12:20 午餐提醒'}</span>
                    {isPreview && <span className="px-1.5 py-0.5 rounded bg-black/20 text-[10px]">預覽模式</span>}
                  </div>
                  <h3 className="text-xl font-black mt-0.5">
                    {isQuick ? '📤 記得送出今日速報表' : '🍱 記得填寫小當家表單'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => isPreview ? setActiveReminder(null) : handleSnoozeReminder(activeReminder.type, 10)}
                  className="p-1 rounded-lg bg-white/15 hover:bg-white/25 text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className={`p-6 space-y-4 ${isQuick ? 'bg-[#F5F8FB]' : 'bg-[#FDFBF4]'}`}>
                {isPreview && (
                  <div className="grid grid-cols-2 gap-1.5 bg-white/80 p-1 rounded-2xl border border-slate-200">
                    <button
                      type="button"
                      onClick={() => setActiveReminder({ type: 'quickReport', isPreview: true })}
                      className={`py-1.5 rounded-xl text-xs font-black transition ${isQuick ? 'bg-[#5B7C99] text-white shadow-sm' : 'text-slate-500 hover:bg-slate-100'}`}
                    >
                      08:15 速報表
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveReminder({ type: 'lunch', isPreview: true })}
                      className={`py-1.5 rounded-xl text-xs font-black transition ${!isQuick ? 'bg-[#C89648] text-white shadow-sm' : 'text-slate-500 hover:bg-slate-100'}`}
                    >
                      12:20 小當家
                    </button>
                  </div>
                )}

                <div className="space-y-2.5">
                  <p className="text-sm font-bold text-slate-700 leading-relaxed">
                    {isQuick
                      ? `提醒您確認【${classTitle}】今日（${realTodayStr}）的速報表填寫狀態。若剛在學校 Google 表單填完，請點下方「立即同步試算表」更新時間。`
                      : `午餐時間到了！提醒您填寫【${classTitle}】今日（${realTodayStr}）的「小當家」表單。填完後點「今天已完成」或「立即同步試算表」，大屏與您的電腦都會同步更新完成時間。`}
                  </p>

                  <div className="bg-white border border-slate-200 rounded-2xl p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-100">
                      <span className="text-[11px] font-black text-slate-500">
                        📅 今日（{realTodayStr}）填寫紀錄
                        {broadcastLastSync ? `・${broadcastLastSync} 同步` : ''}
                      </span>
                      <button
                        type="button"
                        disabled={broadcastSyncing}
                        onClick={() => loadSchoolBroadcasts(true)}
                        className="px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 border border-slate-200 text-[11px] font-black flex items-center gap-1 transition"
                      >
                        <RefreshCw className={`w-3 h-3 ${broadcastSyncing ? 'animate-spin' : ''}`} />
                        {broadcastSyncing ? '同步中...' : '立即同步試算表'}
                      </button>
                    </div>

                    <div className={`flex items-center justify-between gap-2 text-xs font-black px-2.5 py-2 rounded-xl border ${
                      isTodayQuickReportDone ? 'bg-[#EEF2EE] border-[#CCD2CC] text-[#4F6151]' : 'bg-slate-50 border-slate-200 text-slate-500'
                    } ${isQuick ? 'ring-1 ring-[#5B7C99]/50' : ''}`}>
                      <span>
                        {isTodayQuickReportDone
                          ? `✅ 速報表：已完成（${todayQuickReportTimeLabel}）`
                          : '⏳ 速報表：尚未偵測到填寫紀錄'}
                      </span>
                      {canUnmarkQuick && (
                        <button
                          type="button"
                          onClick={() => {
                            handleUnmarkDailyTaskDone('quickReport', realTodayStr);
                            showToast('↩️ 已將今日速報表改回未填');
                          }}
                          className="text-[10px] underline text-slate-500 hover:text-rose-600 shrink-0"
                        >
                          改回未填
                        </button>
                      )}
                    </div>

                    <div className={`flex items-center justify-between gap-2 text-xs font-black px-2.5 py-2 rounded-xl border ${
                      isTodayLunchDone ? 'bg-[#EEF2EE] border-[#CCD2CC] text-[#4F6151]' : 'bg-slate-50 border-slate-200 text-slate-500'
                    } ${!isQuick ? 'ring-1 ring-[#C89648]/50' : ''}`}>
                      <span>
                        {isTodayLunchDone
                          ? `✅ 小當家：已完成（${todayLunchTimeLabel}）`
                          : '⏳ 小當家：尚未偵測到填寫紀錄'}
                      </span>
                      {canUnmarkLunch && (
                        <button
                          type="button"
                          onClick={() => {
                            handleUnmarkDailyTaskDone('lunch', realTodayStr);
                            showToast('↩️ 已將今日小當家改回未填');
                          }}
                          className="text-[10px] underline text-slate-500 hover:text-rose-600 shrink-0"
                        >
                          改回未填
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="space-y-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (isQuick) {
                        if (selectedDate !== realTodayStr) setSelectedDate(realTodayStr);
                        handleSnoozeReminder('quickReport', 2);
                        handleSubmitSpeedReport();
                      } else {
                        window.open(LUNCH_FORM_URL, '_blank', 'noopener,noreferrer');
                        handleSnoozeReminder('lunch', 5);
                        showToast('🍱 已開啟小當家表單，切回本頁會自動同步，也可手動按「今天已完成」');
                      }
                    }}
                    className={`w-full py-3 rounded-2xl text-white font-black text-sm shadow-sm transition hover:opacity-95 ${isQuick ? 'bg-[#5B7C99]' : 'bg-[#C89648]'}`}
                  >
                    {isQuick ? '📤 立即前往送出速報表' : '🍱 前往填寫小當家表單'}
                  </button>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const hm = handleMarkDailyTaskDone(activeReminder.type, realTodayStr);
                        if (!isPreview) setActiveReminder(null);
                        showToast(
                          isQuick
                            ? `✅ 已標記今日速報表完成（${hm}），同步更新完成！`
                            : `✅ 已標記今日小當家完成（${hm}），同步更新完成！`
                        );
                      }}
                      className="py-2.5 rounded-xl bg-white hover:bg-emerald-50 border border-slate-300 text-slate-700 font-black text-xs transition"
                    >
                      {isQuick ? '✅ 我已經填過了' : '✅ 今天已完成'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (isPreview) {
                          setActiveReminder(null);
                        } else {
                          handleSnoozeReminder(activeReminder.type, 10);
                          showToast('⏰ 將於 10 分鐘後再次提醒');
                        }
                      }}
                      className="py-2.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-500 font-bold text-xs transition"
                    >
                      {isPreview ? '關閉預覽' : '⏰ 10 分鐘後提醒'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

// ============================================================================
// 模組 1B：後台早自習出缺勤、盾牌折抵與分天備忘錄總覽 (AttendanceAdminReport)
// ============================================================================
function AttendanceAdminReport({
  students, attendanceData, onUpdateAttendance, classTitle, showToast, openConfirm
}) {
  const [subTab, setSubTab] = useState('summary');
  const [filterMode, setFilterMode] = useState('all');
  const [sortBy, setSortBy] = useState('number');
  const [newColInput, setNewColInput] = useState('');
  const [memoDate, setMemoDate] = useState(getTodayStr());
  const [memoText, setMemoText] = useState('');

  const records = attendanceData?.records || {};
  const stats = attendanceData?.stats || {};
  const dailyMemos = useMemo(() => attendanceData?.dailyMemos || {}, [attendanceData?.dailyMemos]);
  const collections = Array.isArray(attendanceData?.collections) ? attendanceData.collections : [];
  const activeCollections = collections.filter(c => !c.archived);
  const todayStr = getTodayStr();
  const todayRec = records[todayStr] || { settled: false, noContactBook: false, students: {} };
  const weekDates = useMemo(() => getWeekDates(todayStr), [todayStr]);
  const weekdaysMonToFri = useMemo(() => weekDates.slice(0, 5), [weekDates]);
  const thisMonthPrefix = todayStr.slice(0, 7);

  const currentMemoDateText =
    dailyMemos[memoDate]?.text ||
    (memoDate === todayStr ? attendanceData?.teacherMemo?.text || '' : '');

  useEffect(() => {
    setMemoText(currentMemoDateText);
  }, [memoDate, currentMemoDateText]);

  const getStat = (stuKey) => ({
    accumulatedLate: 0,
    streak: 0,
    shields: 0,
    ...(stats[stuKey] || {})
  });

  const memoHistoryList = useMemo(() => {
    const merged = { ...dailyMemos };
    if (attendanceData?.teacherMemo?.text && !merged[todayStr]) {
      merged[todayStr] = attendanceData.teacherMemo;
    }
    return Object.entries(merged)
      .filter(([, v]) => v && v.text)
      .sort((a, b) => b[0].localeCompare(a[0]));
  }, [dailyMemos, attendanceData?.teacherMemo, todayStr]);

  const todayUnsubmittedContact = useMemo(() => {
    if (todayRec.noContactBook) return [];
    return students.filter(s => {
      const info = todayRec.students?.[String(s.number)];
      return info?.status !== 'leave' && info?.status !== 'truant' && !info?.contactBookSubmitted;
    });
  }, [students, todayRec]);

  const handleMarkContactLateSubmit = (stu) => {
    const key = String(stu.number);
    const prev = todayRec.students?.[key] || { status: 'ontime' };
    onUpdateAttendance({
      ...attendanceData,
      records: {
        ...records,
        [todayStr]: {
          ...todayRec,
          students: {
            ...(todayRec.students || {}),
            [key]: { ...prev, contactBookSubmitted: true, contactBookMissing: false }
          }
        }
      }
    });
    showToast(`✅ 已補登 ${stu.number}號 ${stu.name} 繳交今日聯絡簿`);
  };

  const handleToggleCollectionSubmit = (colId, stu) => {
    const key = String(stu.number);
    const nextCols = collections.map(c => {
      if (c.id !== colId) return c;
      const list = ensureArray(c.submitted).map(String);
      const exists = list.includes(key);
      return { ...c, submitted: exists ? list.filter(n => n !== key) : [...list, key] };
    });
    onUpdateAttendance({ ...attendanceData, collections: nextCols });
    showToast(`✅ 已標記 ${stu.number}號 ${stu.name} 繳交`);
  };

  const handleAddBackendCollection = (e) => {
    e.preventDefault();
    const title = newColInput.trim();
    if (!title) return;
    const item = { id: `col-${Date.now()}`, title, date: todayStr, submitted: [], archived: false };
    onUpdateAttendance({ ...attendanceData, collections: [item, ...collections] });
    setNewColInput('');
    showToast(`📋 已新增收件追蹤「${title}」`);
  };

  const handleArchiveCollection = (col) => {
    openConfirm(`將「${col.title}」標記為已完成並歸檔隱藏嗎？`, () => {
      onUpdateAttendance({
        ...attendanceData,
        collections: collections.map(c => c.id === col.id ? { ...c, archived: true } : c)
      });
      showToast(`✅ 已歸檔「${col.title}」`);
    });
  };

  const handleDeleteCollection = (col) => {
    openConfirm(`確定永久刪除收件項目「${col.title}」嗎？`, () => {
      onUpdateAttendance({
        ...attendanceData,
        collections: collections.filter(c => c.id !== col.id)
      });
      showToast(`🗑️ 已刪除「${col.title}」`);
    });
  };

  const handleSaveAdminMemo = (e) => {
    e.preventDefault();
    const clean = memoText.trim();
    const nowTime = new Date();
    const hm = `${String(nowTime.getHours()).padStart(2, '0')}:${String(nowTime.getMinutes()).padStart(2, '0')}`;
    const updatedAt = clean ? `${nowTime.toLocaleDateString('zh-TW')} ${hm}` : '';
    const nextDailyMemos = { ...dailyMemos };
    if (clean) nextDailyMemos[memoDate] = { text: clean, updatedAt };
    else delete nextDailyMemos[memoDate];
    const nextPayload = { ...attendanceData, dailyMemos: nextDailyMemos };
    if (memoDate === todayStr) nextPayload.teacherMemo = { text: clean, updatedAt };
    onUpdateAttendance(nextPayload);
    showToast(clean ? `📢 已儲存【${memoDate}】轉達備忘錄並同步教室大屏！` : `🗑️ 已清空【${memoDate}】轉達備忘錄`);
  };

  const handleAdminUseShield = (stu) => {
    const key = String(stu.number);
    const st = getStat(key);
    if (st.shields <= 0) {
      showToast(`⚠️ ${stu.number}號 ${stu.name} 目前沒有 🛡️ 盾牌`);
      return;
    }
    const nextShields = st.shields - 1;
    const prevRec = todayRec.students?.[key] || { status: 'ontime', time: '', contactBookSubmitted: false };
    const nextUsed = (Number(prevRec.usedShields) || 0) + 1;
    onUpdateAttendance({
      ...attendanceData,
      records: {
        ...records,
        [todayStr]: {
          ...todayRec,
          students: {
            ...(todayRec.students || {}),
            [key]: { ...prevRec, usedShields: nextUsed }
          }
        }
      },
      stats: { ...stats, [key]: { ...st, shields: nextShields } }
    });
    showToast(`🛡️ 已登記 ${stu.number}號 ${stu.name} 使用掉 1 張盾牌（剩餘 ${nextShields} 張）`);
  };

  const studentSummaries = useMemo(() => {
    return students.map(s => {
      const key = String(s.number);
      const st = getStat(key);
      let weekLate = 0, monthLate = 0, totalLate = 0, totalLeave = 0, totalTruant = 0, weekContact = 0, totalContact = 0;

      Object.entries(records).forEach(([dateKey, dayRec]) => {
        const info = dayRec?.students?.[key];
        if (info?.status === 'late') {
          totalLate += 1;
          if (weekDates.includes(dateKey)) weekLate += 1;
          if (dateKey.startsWith(thisMonthPrefix)) monthLate += 1;
        } else if (info?.status === 'leave') {
          totalLeave += 1;
        } else if (info?.status === 'truant') {
          totalTruant += 1;
        }
        if (!dayRec?.noContactBook && info?.status !== 'leave' && info?.status !== 'truant') {
          const isUnfinished = info ? (info.contactBookSubmitted === false || info.contactBookMissing === true) : false;
          if (isUnfinished) {
            totalContact += 1;
            if (weekDates.includes(dateKey)) weekContact += 1;
          }
        }
      });

      return { ...s, ...st, weekLate, monthLate, totalLate, totalLeave, totalTruant, weekContact, totalContact };
    });
  }, [students, records, stats, weekDates, thisMonthPrefix]);

  const filteredSummaries = useMemo(() => {
    let list = [...studentSummaries];
    if (filterMode === 'alert') list = list.filter(s => s.weekLate >= 3 || s.totalLate > 0);
    else if (filterMode === 'contact') list = list.filter(s => s.totalContact > 0);

    if (sortBy === 'shields') list.sort((a, b) => (b.shields - a.shields) || (a.number - b.number));
    else if (sortBy === 'weekLate') list.sort((a, b) => (b.weekLate - a.weekLate) || (b.totalLate - a.totalLate) || (a.number - b.number));
    else list.sort((a, b) => a.number - b.number);
    return list;
  }, [studentSummaries, filterMode, sortBy]);

  const dailyList = useMemo(() => {
    return Object.entries(records)
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([dateKey, dayRec]) => {
        const stuMap = dayRec?.students || {};
        const lates = [];
        const leaves = [];
        const truants = [];
        const unsubmittedContacts = [];
        students.forEach(stu => {
          const info = stuMap[String(stu.number)];
          const label = `${stu.number}號 ${stu.name}`;
          if (info?.status === 'late') lates.push({ label, time: info.time || '' });
          if (info?.status === 'leave') leaves.push(`${getLeaveLabel(info)}:${label}`);
          if (info?.status === 'truant') truants.push(label);
          if (!dayRec?.noContactBook && info?.status !== 'leave' && info?.status !== 'truant' && !info?.contactBookSubmitted) {
            unsubmittedContacts.push(label);
          }
        });
        const memoItem = dailyMemos[dateKey] || (dateKey === todayStr ? attendanceData?.teacherMemo : null);
        return {
          dateKey,
          settled: !!dayRec?.settled,
          noContactBook: !!dayRec?.noContactBook,
          quickReportSubmittedAt: dayRec?.quickReportSubmittedAt || '',
          lunchFormDoneAt: dayRec?.lunchFormDoneAt || '',
          lates,
          leaves,
          truants,
          contacts: unsubmittedContacts,
          memoText: memoItem?.text || ''
        };
      });
  }, [records, students, dailyMemos, attendanceData?.teacherMemo, todayStr]);

  const weeklyAlertList = studentSummaries.filter(s => s.weekLate >= 3).sort((a, b) => b.weekLate - a.weekLate);
  const shieldHoldersList = studentSummaries.filter(s => s.shields > 0).sort((a, b) => Number(a.number) - Number(b.number));
  const totalWeekLates = studentSummaries.reduce((acc, s) => acc + s.weekLate, 0);
  const totalShieldHolders = shieldHoldersList.length;

  const handleDeleteDayRecord = (dateKey) => {
    openConfirm(`確定刪除【${dateKey}】的點名紀錄嗎？（此操作僅移除當日紀錄，不會自動回溯已結算的累積數字）`, () => {
      const nextRecords = { ...records };
      delete nextRecords[dateKey];
      onUpdateAttendance({ ...attendanceData, records: nextRecords });
      showToast(`🗑️ 已刪除 ${dateKey} 的紀錄`);
    });
  };

  const handleExportSummary = () => {
    const headers = ['座號', '姓名', '性別', '本週遲到', '本月遲到', '累計遲到總次數', '連續準時', '榮譽盾牌', '本週聯絡簿未交', '累計聯絡簿未交', '請假(有告知)', '曠課(未告知)'];
    const rows = studentSummaries.map(s => [
      s.number, s.name, s.gender, s.weekLate, s.monthLate, s.totalLate,
      s.streak, s.shields, s.weekContact, s.totalContact, s.totalLeave, s.totalTruant
    ]);
    downloadCSV(`${classTitle}_早自習出缺勤總表_${todayStr}.csv`, headers, rows);
    showToast('📥 已匯出全班出缺勤總表 CSV');
  };

  return (
    <div className="space-y-5">
      {/* 1. 本週遲到 3 次以上留意名單 ＆ 榮譽盾牌折抵區 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-3xl p-5 border-2 border-[#D9534F] shadow-sm space-y-3">
          <div>
            <h3 className="text-base font-black text-[#B83B37] flex items-center gap-2">
              ⚠️ 本週遲到 3 次以上需留意名單 ({weeklyAlertList.length} 人)
            </h3>
            <p className="text-xs font-bold text-slate-500 mt-0.5">
              本週累計遲到滿 3 天（含）以上的同學，大屏座位表也會同步以醒目橘紅框提醒。
            </p>
          </div>
          {weeklyAlertList.length === 0 ? (
            <div className="text-xs font-black text-[#4F6151] bg-[#EEF2EE] px-4 py-3 rounded-2xl border border-[#CCD2CC]">
              🎉 本週目前沒有累計遲到 3 次以上的同學！
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {weeklyAlertList.map(s => (
                <div key={s.id} className="px-3 py-2 rounded-2xl bg-[#FFEFE2] border-2 border-[#D9534F] text-[#8A2C29] text-xs font-black flex items-center gap-1.5 shadow-sm">
                  <span>{s.number}號 {s.name}</span>
                  <span className="px-1.5 py-0.5 rounded-md bg-[#D9534F] text-white text-[11px]">本週 {s.weekLate} 次</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-3xl p-5 border-2 border-[#99A8B5] shadow-sm space-y-3">
          <div>
            <h3 className="text-base font-black text-[#3F5364] flex items-center gap-2">
              🛡️ 榮譽盾牌名單 ＆ 折抵使用 ({shieldHoldersList.length} 人)
            </h3>
            <p className="text-xs font-bold text-slate-500 mt-0.5">
              連續 3 天準時自動獲得 1 張盾牌；點擊下方同學即可直接扣除 1 張盾牌作為折抵。
            </p>
          </div>
          {shieldHoldersList.length === 0 ? (
            <div className="text-xs font-bold text-slate-500 bg-slate-50 px-4 py-3 rounded-2xl border border-slate-200">
              ⭐ 目前尚無持有盾牌的同學，持續準時集滿 3 顆星即可獲得！
            </div>
          ) : (
            <div className="flex flex-wrap gap-2 max-h-36 overflow-y-auto pr-1">
              {shieldHoldersList.map(s => (
                <button
                  key={s.id}
                  onClick={() => handleAdminUseShield(s)}
                  title="點擊登記使用掉 1 張盾牌"
                  className="px-3 py-1.5 rounded-2xl bg-[#ECEFF1] hover:bg-[#5C7488] hover:text-white border-2 border-[#99A8B5] text-[#2D3D4A] text-xs font-black flex items-center gap-1.5 transition shadow-sm"
                >
                  <span>{s.number}號 {s.name}</span>
                  <span className="px-1.5 py-0.5 rounded-md bg-[#5C7488] text-white text-[10px]">🛡️ ×{s.shields}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 2. 分天「請幫老師轉達」遠端備忘錄 */}
      <div className="bg-white rounded-3xl p-5 border-2 border-[#C09D9B] shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-black text-slate-800 flex items-center gap-2">
              📢 「請幫老師轉達」每日分天備忘錄（共已記錄 {memoHistoryList.length} 天）
            </h3>
            <p className="text-xs font-bold text-slate-400">
              依日期獨立儲存，教室大屏切換到該日就會直接展開顯示；下方可檢視本週哪幾天已有打備忘錄。
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-black text-slate-500">本週紀錄：</span>
            {weekdaysMonToFri.map((d, idx) => {
              const hasMemo = Boolean(dailyMemos[d]?.text || (d === todayStr && attendanceData?.teacherMemo?.text));
              const isSelected = d === memoDate;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => setMemoDate(d)}
                  title={`${d}：${hasMemo ? '已打備忘錄' : '尚未填寫'}`}
                  className={`px-2 py-1 rounded-lg text-xs font-black border transition ${
                    hasMemo
                      ? 'bg-[#738A75] text-white border-[#738A75]'
                      : 'bg-slate-50 text-slate-400 border-slate-200 hover:border-slate-400'
                  } ${isSelected ? 'ring-2 ring-offset-1 ring-[#976666]' : ''}`}
                >
                  週{WEEKDAY_LABELS[idx]} {hasMemo ? '✅' : '⚪'}
                </button>
              );
            })}
          </div>
        </div>

        <form onSubmit={handleSaveAdminMemo} className="space-y-2.5 bg-slate-50 p-3.5 rounded-2xl border border-slate-200">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-black text-slate-700">📅 選擇日期：</span>
              <input
                type="date"
                value={memoDate}
                onChange={e => setMemoDate(e.target.value)}
                className="bg-white border border-slate-300 rounded-xl px-3 py-1 text-xs font-black text-indigo-700 outline-none"
              />
              {dailyMemos[memoDate]?.updatedAt && (
                <span className="text-[11px] font-bold text-slate-400">上次儲存：{dailyMemos[memoDate].updatedAt}</span>
              )}
            </div>
            <div className="flex items-center gap-2">
              {memoText && (
                <button
                  type="button"
                  onClick={() => {
                    setMemoText('');
                    const nextDaily = { ...dailyMemos };
                    delete nextDaily[memoDate];
                    const nextPayload = { ...attendanceData, dailyMemos: nextDaily };
                    if (memoDate === todayStr) nextPayload.teacherMemo = { text: '', updatedAt: '' };
                    onUpdateAttendance(nextPayload);
                    showToast(`🗑️ 已清空【${memoDate}】備忘錄`);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-rose-50 text-rose-700 font-bold text-xs"
                >
                  清空此日
                </button>
              )}
              <button type="submit" className="px-4 py-1.5 rounded-xl bg-[#976666] hover:bg-[#7F5252] text-white font-black text-xs shadow-sm">
                儲存【{memoDate}】備忘錄
              </button>
            </div>
          </div>
          <textarea
            rows="3"
            value={memoText}
            onChange={e => setMemoText(e.target.value)}
            placeholder={`輸入 ${memoDate} 要交代學生做的事情（儲存後該日教室大屏會直接展開顯示）...`}
            className="w-full bg-white border border-slate-200 rounded-2xl p-3 text-sm font-bold outline-none focus:border-[#976666]"
          />
        </form>

        {memoHistoryList.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-xs font-black text-slate-600">🗂️ 已記錄的每日備忘錄清單（點擊可檢視／修改）：</div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-44 overflow-y-auto pr-1">
              {memoHistoryList.map(([d, item]) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setMemoDate(d)}
                  className={`text-left p-2.5 rounded-xl border transition ${
                    d === memoDate ? 'bg-[#F5ECEC] border-[#976666]' : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] font-black text-[#835555] mb-0.5">
                    <span>📅 {d}</span>
                    {item.updatedAt && <span className="text-slate-400 font-bold">{item.updatedAt}</span>}
                  </div>
                  <div className="text-xs font-bold text-slate-700 line-clamp-2 whitespace-pre-wrap">{item.text}</div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 3. 後台待辦收件與聯絡簿未交提醒中心 */}
      <div className="bg-white rounded-3xl p-5 border-2 border-[#C7B9A9] shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-black text-slate-800 flex items-center gap-2">
              📋 後台待追蹤提醒：今日聯絡簿 ＆ 各項未繳名單
            </h3>
            <p className="text-xs font-bold text-slate-400">點擊任一位尚未繳交的學生，即可直接補登為「已繳交」</p>
          </div>
          <form onSubmit={handleAddBackendCollection} className="flex items-center gap-1.5">
            <input
              type="text"
              value={newColInput}
              onChange={e => setNewColInput(e.target.value)}
              placeholder="新增要收的項目（如：回條）"
              className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold outline-none focus:border-indigo-500 w-48"
            />
            <button type="submit" className="px-3.5 py-1.5 rounded-xl bg-indigo-600 text-white font-black text-xs flex items-center gap-1">
              <Plus className="w-3.5 h-3.5" /> 新增收件
            </button>
          </form>
        </div>

        <div className="p-3.5 rounded-2xl bg-[#F4EFE8] border border-[#DBD2C9]">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <span className="text-xs font-black text-[#6B5C4D]">
              📓 今日 ({todayStr}) 聯絡簿尚未繳交：{todayRec.noContactBook ? '今日設定為免收 🌿' : `${todayUnsubmittedContact.length} 人`}
            </span>
          </div>
          {!todayRec.noContactBook && (
            todayUnsubmittedContact.length === 0 ? (
              <div className="text-xs font-black text-[#4F6151]">🎉 全班今日聯絡簿已全數繳齊！</div>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {todayUnsubmittedContact.map(stu => (
                  <button
                    key={stu.id}
                    onClick={() => handleMarkContactLateSubmit(stu)}
                    title="點擊補登已繳交"
                    className="px-2.5 py-1 rounded-xl bg-white hover:bg-[#738A75] hover:text-white border border-[#C7B9A9] text-xs font-black text-[#5C4E42] transition"
                  >
                    {stu.number}號 {stu.name}
                  </button>
                ))}
              </div>
            )
          )}
        </div>

        {activeCollections.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {activeCollections.map(col => {
              const submittedSet = new Set(ensureArray(col.submitted).map(String));
              const unsubmitted = students.filter(s => !submittedSet.has(String(s.number)));
              return (
                <div key={col.id} className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-black text-sm text-slate-800">📋 {col.title}</span>
                      <span className="ml-2 text-[11px] font-bold text-slate-400">{col.date}</span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-black ${unsubmitted.length === 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'}`}>
                        {unsubmitted.length === 0 ? '已收齊' : `未交 ${unsubmitted.length} 人`}
                      </span>
                      <button onClick={() => handleArchiveCollection(col)} className="px-2 py-0.5 rounded-lg bg-white border border-slate-300 text-[11px] font-black text-slate-600 hover:bg-emerald-50">歸檔</button>
                      <button onClick={() => handleDeleteCollection(col)} className="p-1 text-slate-400 hover:text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  </div>
                  {unsubmitted.length === 0 ? (
                    <div className="text-xs font-black text-[#4F6151]">🎉 全班皆已繳交完畢！</div>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {unsubmitted.map(stu => (
                        <button
                          key={stu.id}
                          onClick={() => handleToggleCollectionSubmit(col.id, stu)}
                          title="點擊標記已繳交"
                          className="px-2.5 py-1 rounded-xl bg-white hover:bg-[#5C7488] hover:text-white border border-slate-300 text-xs font-black text-slate-700 transition"
                        >
                          {stu.number}號 {stu.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 4. 統計指標卡片 */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-3xl p-4 border-2 border-[#D9534F] shadow-sm">
          <div className="text-xs font-black text-[#B83B37]">⚠️ 本週遲到≥3次</div>
          <div className="text-3xl font-black text-slate-800 mt-1">{weeklyAlertList.length} <span className="text-sm font-bold text-slate-400">位同學</span></div>
        </div>
        <div className="bg-white rounded-3xl p-4 border-2 border-rose-200 shadow-sm">
          <div className="text-xs font-black text-rose-600">⏰ 本週遲到人次</div>
          <div className="text-3xl font-black text-slate-800 mt-1">{totalWeekLates} <span className="text-sm font-bold text-slate-400">次</span></div>
        </div>
        <div className="bg-white rounded-3xl p-4 border-2 border-amber-200 shadow-sm">
          <div className="text-xs font-black text-amber-600">📓 今日聯絡簿未交</div>
          <div className="text-3xl font-black text-slate-800 mt-1">{todayRec.noContactBook ? '免收' : todayUnsubmittedContact.length} <span className="text-sm font-bold text-slate-400">{todayRec.noContactBook ? '' : '人'}</span></div>
        </div>
        <div className="bg-white rounded-3xl p-4 border-2 border-indigo-200 shadow-sm">
          <div className="text-xs font-black text-indigo-600">🛡️ 擁有榮譽盾牌</div>
          <div className="text-3xl font-black text-slate-800 mt-1">{totalShieldHolders} <span className="text-sm font-bold text-slate-400">位同學</span></div>
        </div>
      </div>

      {/* 5. 全班累積總表 / 每日歷史紀錄 */}
      <div className="bg-white rounded-3xl shadow-sm border border-slate-200/80 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex bg-slate-100 p-1 rounded-2xl">
            <button onClick={() => setSubTab('summary')} className={`px-4 py-2 rounded-xl font-black text-sm ${subTab === 'summary' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500'}`}>👥 全班累積總表</button>
            <button onClick={() => setSubTab('daily')} className={`px-4 py-2 rounded-xl font-black text-sm ${subTab === 'daily' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500'}`}>📅 每日歷史紀錄 ({dailyList.length})</button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {subTab === 'summary' && (
              <>
                <select value={filterMode} onChange={e => setFilterMode(e.target.value)} className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-black text-slate-700 outline-none">
                  <option value="all">顯示全部學生</option>
                  <option value="alert">只看有遲到紀錄</option>
                  <option value="contact">只看有聯絡簿未交</option>
                </select>
                <select value={sortBy} onChange={e => setSortBy(e.target.value)} className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-black text-slate-700 outline-none">
                  <option value="number">依座號排序</option>
                  <option value="weekLate">依本週遲到優先</option>
                  <option value="shields">依榮譽盾牌優先</option>
                </select>
              </>
            )}
            <button onClick={handleExportSummary} className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-black text-xs flex items-center gap-1.5">
              <Download className="w-3.5 h-3.5" /> 匯出總表 CSV
            </button>
          </div>
        </div>

        {subTab === 'summary' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left whitespace-nowrap">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-black text-slate-500">
                <tr>
                  <th className="p-3 text-center">座號</th>
                  <th className="p-3">姓名</th>
                  <th className="p-3 text-center">本週遲到</th>
                  <th className="p-3 text-center">本月遲到</th>
                  <th className="p-3 text-center">累計遲到</th>
                  <th className="p-3 text-center">連續準時</th>
                  <th className="p-3 text-center">榮譽盾牌</th>
                  <th className="p-3 text-center">本週/累計聯絡簿未交</th>
                  <th className="p-3 text-center">請假 / 曠課</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-bold text-slate-700">
                {filteredSummaries.map(s => (
                  <tr key={s.id} className={s.weekLate >= 3 ? 'bg-[#FFEFE2]/70 hover:bg-[#FFEFE2]' : 'hover:bg-indigo-50/30'}>
                    <td className="p-3 text-center">
                      <span className={`px-2 py-0.5 rounded-lg text-xs font-black ${s.gender === '男' ? 'bg-[#DCE5EC] text-[#2D3D4A]' : 'bg-[#F2E2E1] text-[#523434]'}`}>
                        {s.number}
                      </span>
                    </td>
                    <td className="p-3 font-black text-slate-900">{s.name}</td>
                    <td className="p-3 text-center">
                      {s.weekLate >= 3 ? (
                        <span className="px-2 py-0.5 rounded-full bg-[#D9534F] text-white font-black text-xs">⚠️ {s.weekLate} 次</span>
                      ) : (
                        <span className={s.weekLate > 0 ? 'px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 font-black' : 'text-slate-400'}>{s.weekLate}</span>
                      )}
                    </td>
                    <td className="p-3 text-center text-slate-600">{s.monthLate}</td>
                    <td className="p-3 text-center text-slate-600">{s.totalLate}</td>
                    <td className="p-3 text-center text-xs">{'⭐'.repeat(Math.min(3, s.streak))}{'☆'.repeat(Math.max(0, 3 - s.streak))}</td>
                    <td className="p-3 text-center">
                      {s.shields > 0 ? (
                        <button onClick={() => handleAdminUseShield(s)} title="點擊登記使用 1 張盾牌" className="px-2.5 py-0.5 rounded-md bg-indigo-50 hover:bg-[#5C7488] hover:text-white text-indigo-700 font-black text-xs transition">
                          🛡️ ×{s.shields}
                        </button>
                      ) : <span className="text-slate-300">-</span>}
                    </td>
                    <td className="p-3 text-center">
                      {s.totalContact > 0 ? (
                        <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-black">📓 {s.weekContact} / {s.totalContact}</span>
                      ) : <span className="text-slate-300">0</span>}
                    </td>
                    <td className="p-3 text-center">
                      <span className="text-violet-600">{s.totalLeave || 0}</span>
                      <span className="text-slate-300 mx-1">/</span>
                      <span className={s.totalTruant > 0 ? 'text-[#8C533E] font-black' : 'text-slate-400'}>{s.totalTruant || 0}</span>
                    </td>
                  </tr>
                ))}
                {filteredSummaries.length === 0 && (
                  <tr><td colSpan="9" className="p-8 text-center text-xs font-bold text-slate-400">沒有符合條件的學生紀錄</td></tr>
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="space-y-3">
            {dailyList.length === 0 && (
              <div className="text-center py-10 text-xs font-bold text-slate-400">目前尚無每日早自習點名紀錄</div>
            )}
            {dailyList.map(day => (
              <div key={day.dateKey} className="p-4 rounded-2xl border-2 border-slate-200/80 bg-slate-50/50 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-black text-sm text-slate-800">📅 {day.dateKey}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-black ${day.settled ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}`}>
                      {day.settled ? '✅ 已結算' : '⏳ 尚未結算'}
                    </span>
                    {day.noContactBook && (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-black bg-[#EEF2EE] text-[#4F6151]">🌿 免收聯絡簿</span>
                    )}
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-black ${day.quickReportSubmittedAt ? 'bg-[#DCE7F0] text-[#3F5364]' : 'bg-slate-200/80 text-slate-500'}`}>
                      {day.quickReportSubmittedAt ? `📤 速報表已填 (${day.quickReportSubmittedAt})` : '📤 速報表未填'}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-black ${day.lunchFormDoneAt ? 'bg-[#EEF2EE] text-[#4F6151]' : 'bg-slate-200/80 text-slate-500'}`}>
                      {day.lunchFormDoneAt ? `🍱 小當家已填 (${day.lunchFormDoneAt})` : '🍱 小當家未填'}
                    </span>
                    {day.memoText && (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-black bg-[#F5ECEC] text-[#835555]">📢 已留備忘錄</span>
                    )}
                  </div>
                  <button onClick={() => handleDeleteDayRecord(day.dateKey)} className="text-xs font-bold text-slate-400 hover:text-rose-600 flex items-center gap-1">
                    <Trash2 className="w-3.5 h-3.5" /> 刪除此日
                  </button>
                </div>
                {day.memoText && (
                  <div className="bg-[#FAF8F5] border border-[#C09D9B] rounded-xl px-3 py-2 text-xs font-bold text-[#4A5056] whitespace-pre-wrap">
                    📢 轉達備忘錄：{day.memoText}
                  </div>
                )}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-xs font-bold">
                  <div className="bg-white p-2.5 rounded-xl border border-rose-100">
                    <div className="text-rose-600 font-black mb-1">⏰ 遲到 ({day.lates.length})</div>
                    <div className="text-slate-700">{day.lates.length > 0 ? day.lates.map(l => `${l.label}${l.time ? `(${l.time}到)` : '(未登記到校)'}`).join('、') : '全員準時 🎉'}</div>
                  </div>
                  <div className="bg-white p-2.5 rounded-xl border border-violet-100">
                    <div className="text-violet-600 font-black mb-1">🏥 請假 / 🚨 曠課 ({day.leaves.length + day.truants.length})</div>
                    <div className="text-slate-700">
                      {day.leaves.length === 0 && day.truants.length === 0 ? '無' : [
                        ...day.leaves,
                        ...day.truants.map(n => `曠課:${n}`)
                      ].join('、')}
                    </div>
                  </div>
                  <div className="bg-white p-2.5 rounded-xl border border-amber-100">
                    <div className="text-amber-700 font-black mb-1">📓 聯絡簿未交 ({day.noContactBook ? '免收' : day.contacts.length})</div>
                    <div className="text-slate-700">{day.noContactBook ? '今日免收' : day.contacts.length > 0 ? day.contacts.join('、') : '全數繳齊 👍'}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 主應用程式 (App)
// ============================================================================
// 模組 1C：段考大屏看板 (ExamBoard — 免登入公開檢視、各班獨立考程)
// ============================================================================
function ExamBoard({
  students, attendanceData, examSchedule, onUpdateExamSchedule,
  classTitle, isAdmin, onGoToAttendance, showToast, openConfirm
}) {
  const boardContainerRef = useRef(null);
  const [now, setNow] = useState(new Date());
  const [isNativeFullscreen, setIsNativeFullscreen] = useState(false);
  const [isPseudoFullscreen, setIsPseudoFullscreen] = useState(false);
  const isFullscreen = isNativeFullscreen || isPseudoFullscreen;

  const schedule = useMemo(() => normalizeExamSchedule(examSchedule), [examSchedule]);
  const todayStr = getTodayStr();

  const pickDefaultDayId = (days) => {
    const todayMatch = days.find(d => d.date === todayStr);
    return todayMatch ? todayMatch.id : (days[0]?.id || '');
  };

  const [selectedDayId, setSelectedDayId] = useState(() => pickDefaultDayId(schedule.days));
  const [manualPeriodNum, setManualPeriodNum] = useState(null);
  const [useTodayAttendance, setUseTodayAttendance] = useState(false);

  // 導師編輯考程彈窗狀態
  const [showEditModal, setShowEditModal] = useState(false);
  const [editDraft, setEditDraft] = useState(null);
  const [editDayIdx, setEditDayIdx] = useState(0);

  // 每秒更新時鐘
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // 切換班級或考程異動時重設／對齊選擇
  useEffect(() => {
    setSelectedDayId(pickDefaultDayId(schedule.days));
    setManualPeriodNum(null);
    setUseTodayAttendance(false);
    setShowEditModal(false);
  }, [classTitle]);

  useEffect(() => {
    if (!schedule.days.some(d => d.id === selectedDayId)) {
      setSelectedDayId(pickDefaultDayId(schedule.days));
    }
  }, [schedule.days, selectedDayId]);

  // 監聽原生全螢幕狀態與 Esc 退出模擬全螢幕
  useEffect(() => {
    const onFsChange = () => setIsNativeFullscreen(Boolean(document.fullscreenElement));
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && isPseudoFullscreen) setIsPseudoFullscreen(false);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isPseudoFullscreen]);

  const handleToggleFullscreen = async () => {
    if (isNativeFullscreen) {
      try { await document.exitFullscreen?.(); } catch (_) {}
      setIsNativeFullscreen(false);
      return;
    }
    if (isPseudoFullscreen) {
      setIsPseudoFullscreen(false);
      return;
    }
    const el = boardContainerRef.current;
    if (el && el.requestFullscreen) {
      try {
        await el.requestFullscreen();
        return;
      } catch (_) {
        // 預覽沙盒或瀏覽器阻擋原生全螢幕時自動改用滿版覆蓋模式
      }
    }
    setIsPseudoFullscreen(true);
  };

  const selectedDay = schedule.days.find(d => d.id === selectedDayId) || schedule.days[0];
  const isSelectedDayToday = selectedDay?.date === todayStr;

  // 計算當日即時節次與狀態（進行中 / 休息 / 尚未開始 / 今日結束 / 非當日預覽）
  const liveStatus = useMemo(() => {
    const periods = selectedDay?.periods || [];
    if (periods.length === 0) {
      return { state: 'preview', period: null, nextPeriod: null, countdownSec: 0, progressPct: 0, label: '無節次資料' };
    }
    if (!isSelectedDayToday) {
      return { state: 'preview', period: null, nextPeriod: periods[0], countdownSec: 0, progressPct: 0, label: '考程預覽（非今日）' };
    }

    const nowSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
    const mapped = periods
      .map(p => {
        const sMin = parseTimeStrToMins(p.start);
        const eMin = parseTimeStrToMins(p.end);
        return { p, sSec: sMin !== null ? sMin * 60 : null, eSec: eMin !== null ? eMin * 60 : null };
      })
      .filter(x => x.sSec !== null && x.eSec !== null && x.eSec > x.sSec)
      .sort((a, b) => a.sSec - b.sSec);

    if (mapped.length === 0) {
      return { state: 'preview', period: null, nextPeriod: null, countdownSec: 0, progressPct: 0, label: '尚未設定有效時間' };
    }

    if (nowSec < mapped[0].sSec) {
      return {
        state: 'before',
        period: null,
        nextPeriod: mapped[0].p,
        countdownSec: mapped[0].sSec - nowSec,
        progressPct: 0,
        label: '尚未開考'
      };
    }

    for (let i = 0; i < mapped.length; i++) {
      const cur = mapped[i];
      if (nowSec >= cur.sSec && nowSec < cur.eSec) {
        const total = cur.eSec - cur.sSec;
        const elapsed = nowSec - cur.sSec;
        return {
          state: 'active',
          period: cur.p,
          nextPeriod: mapped[i + 1]?.p || null,
          countdownSec: cur.eSec - nowSec,
          progressPct: Math.min(100, Math.max(0, (elapsed / total) * 100)),
          label: cur.p.type === 'exam' ? '考試進行中' : cur.p.type === 'study' ? '自習時間' : '正常上課'
        };
      }
      const nxt = mapped[i + 1];
      if (nxt && nowSec >= cur.eSec && nowSec < nxt.sSec) {
        return {
          state: 'break',
          period: null,
          nextPeriod: nxt.p,
          countdownSec: nxt.sSec - nowSec,
          progressPct: 0,
          label: '下課／準備時間'
        };
      }
    }

    return {
      state: 'after',
      period: null,
      nextPeriod: null,
      countdownSec: 0,
      progressPct: 100,
      label: '今日考程已結束'
    };
  }, [selectedDay, isSelectedDayToday, now]);

  const writingPeriodsInDay = useMemo(
    () => (selectedDay?.periods || []).filter(isSpecialDurationPeriod),
    [selectedDay]
  );

  // 目前大屏主卡要展示的節次（手動選取優先，否則依即時狀態自動判定）
  const isManualMode = manualPeriodNum !== null;
  const displayPeriod = useMemo(() => {
    const periods = selectedDay?.periods || [];
    if (isManualMode) return periods.find(p => p.period === manualPeriodNum) || periods[0] || null;
    if (liveStatus.state === 'active' && liveStatus.period) return liveStatus.period;
    if (liveStatus.nextPeriod) return liveStatus.nextPeriod;
    return periods[0] || null;
  }, [selectedDay, isManualMode, manualPeriodNum, liveStatus]);

  // 判斷請假時使用的節次（未指定節次時顯示當日全部請假紀錄）
  const attendancePeriodNum = useMemo(() => {
    if (isManualMode) return manualPeriodNum;
    if (liveStatus.state === 'active' && liveStatus.period) return liveStatus.period.period;
    if (liveStatus.state === 'break' && liveStatus.nextPeriod) return liveStatus.nextPeriod.period;
    return null;
  }, [isManualMode, manualPeriodNum, liveStatus]);

  // 連動早自習點名資料計算應到、實到、尚未到校、請假
  const attendanceSourceDate = useTodayAttendance ? todayStr : (selectedDay?.date || todayStr);
  const attendanceSummary = useMemo(() => {
    const dayRec = attendanceData?.records?.[attendanceSourceDate] || { students: {} };
    const dayStudents = dayRec.students || {};
    const notArrivedList = [];
    const leaveList = [];
    const arrivedLateList = [];

    students.forEach(s => {
      const rec = dayStudents[String(s.number)];
      if (!rec) return;
      if (rec.status === 'truant') {
        notArrivedList.push({ student: s, reason: '曠課' });
      } else if (rec.status === 'late') {
        if (!rec.time) {
          notArrivedList.push({ student: s, reason: '遲到未到' });
        } else {
          arrivedLateList.push({ student: s, time: rec.time });
        }
      } else if (rec.status === 'leave') {
        if (attendancePeriodNum === null || isStudentOnLeaveForPeriod(rec, attendancePeriodNum)) {
          leaveList.push({ student: s, label: getLeaveLabel(rec) });
        }
      }
    });

    const totalCount = students.length;
    const presentCount = Math.max(0, totalCount - notArrivedList.length - leaveList.length);
    return { totalCount, presentCount, notArrivedList, leaveList, arrivedLateList };
  }, [attendanceData, attendanceSourceDate, students, attendancePeriodNum]);

  const timeHMS = now.toLocaleTimeString('zh-TW', { hour12: false });

  // 決定主看板卡片的配色（純粹依「作文／考試／自習／正常上課」區分，不做倒數變色警告或音效）
  const getPeriodCardTheme = (p, isSelectedHero = false) => {
    if (!p) {
      return {
        box: 'bg-[#F4F1EC] border-[#DBD2C9] text-[#4A5056]',
        badge: 'bg-[#7A848D] text-white',
        label: '無資料'
      };
    }
    if (isSpecialDurationPeriod(p)) {
      return {
        box: isSelectedHero
          ? 'bg-[#FFF8E6] border-[#D99B26] text-[#6B4400]'
          : 'bg-[#FFF8E6] border-[#E0A83B] text-[#6B4400]',
        badge: 'bg-[#C9821E] text-white',
        label: isWritingPeriod(p) ? '寫作測驗' : '加長考試'
      };
    }
    if (p.type === 'exam') {
      return {
        box: 'bg-[#EDF1F4] border-[#5C7488] text-[#2D3D4A]',
        badge: 'bg-[#5C7488] text-white',
        label: '考試'
      };
    }
    if (p.type === 'study') {
      return {
        box: 'bg-[#EEF2EE] border-[#738A75] text-[#2F4631]',
        badge: 'bg-[#738A75] text-white',
        label: '自習'
      };
    }
    return {
      box: 'bg-[#F4F1EC] border-[#A9A29A] text-[#4A4642]',
      badge: 'bg-[#8D857D] text-white',
      label: '正常上課'
    };
  };

  // 導師編輯考程相關操作
  const openEditModal = () => {
    if (!isAdmin) return;
    const cloned = JSON.parse(JSON.stringify(schedule));
    const idx = Math.max(0, cloned.days.findIndex(d => d.id === selectedDay?.id));
    setEditDraft(cloned);
    setEditDayIdx(idx);
    setShowEditModal(true);
  };

  const updateDraftDayDate = (idx, nextDate) => {
    setEditDraft(prev => {
      if (!prev) return prev;
      const days = prev.days.map((d, i) => (i === idx ? { ...d, date: nextDate } : d));
      return { ...prev, days };
    });
  };

  const updateDraftPeriod = (dayIdx, pNum, patch) => {
    setEditDraft(prev => {
      if (!prev) return prev;
      const days = prev.days.map((d, i) => {
        if (i !== dayIdx) return d;
        const periods = d.periods.map(p => {
          if (p.period !== pNum) return p;
          const next = { ...p, ...patch };
          const prevDur = getExamDurationMins(p.start, p.end);

          // 切換「作文 / 寫作測驗 (50 分鐘)」自動調整節次長度與名稱
          if (Object.prototype.hasOwnProperty.call(patch, 'isWriting')) {
            if (patch.isWriting) {
              next.type = 'exam';
              if (!next.subject || next.subject === '自習' || next.subject === '正常上課') {
                next.subject = '寫作測驗';
              }
              next.end = addMinutesToTimeStr(next.start, 50);
            } else if (prevDur === 50) {
              next.end = addMinutesToTimeStr(next.start, 45);
            }
          }

          // 若輸入科目包含「作文／寫作」，自動同步標記為特殊 50 分鐘節次
          if (Object.prototype.hasOwnProperty.call(patch, 'subject')) {
            const matchesWriting = /作文|寫作/.test(String(patch.subject || ''));
            if (matchesWriting && !p.isWriting) {
              next.isWriting = true;
              next.type = 'exam';
              if (prevDur === 45) next.end = addMinutesToTimeStr(next.start, 50);
            }
          }

          // 切換節次類型為自習／正常上課時，自動協助帶入預設名稱
          if (Object.prototype.hasOwnProperty.call(patch, 'type')) {
            if (patch.type === 'study') {
              next.isWriting = false;
              if (!next.subject || next.subject === '正常上課') next.subject = '自習';
              if (prevDur === 50) next.end = addMinutesToTimeStr(next.start, 45);
            } else if (patch.type === 'class') {
              next.isWriting = false;
              if (!next.subject || next.subject === '自習') next.subject = '正常上課';
              if (prevDur === 50) next.end = addMinutesToTimeStr(next.start, 45);
            } else if (patch.type === 'exam' && (next.subject === '自習' || next.subject === '正常上課')) {
              next.subject = '';
            }
          }

          // 修改開始時間時，自動維持原本的 45 或 50 分鐘長度
          if (Object.prototype.hasOwnProperty.call(patch, 'start') && !Object.prototype.hasOwnProperty.call(patch, 'end')) {
            const keepDur = next.isWriting ? 50 : (prevDur > 0 ? prevDur : 45);
            next.end = addMinutesToTimeStr(patch.start, keepDur);
          }

          return next;
        });
        return { ...d, periods };
      });
      return { ...prev, days };
    });
  };

  const handleAddExamDay = () => {
    setEditDraft(prev => {
      if (!prev) return prev;
      const lastDate = prev.days[prev.days.length - 1]?.date || todayStr;
      const dt = new Date(`${lastDate}T00:00:00`);
      if (!Number.isNaN(dt.getTime())) dt.setDate(dt.getDate() + 1);
      const nextDateStr = Number.isNaN(dt.getTime())
        ? todayStr
        : `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
      const nextDays = [...prev.days, buildBlankExamDay(nextDateStr)];
      setEditDayIdx(nextDays.length - 1);
      return { ...prev, days: nextDays };
    });
  };

  const handleDeleteExamDay = (idx) => {
    if (!editDraft || editDraft.days.length <= 1) {
      showToast('⚠️ 至少需保留 1 個考試日期');
      return;
    }
    const target = editDraft.days[idx];
    openConfirm(`確定要刪除考試日期【${formatExamDayShortLabel(target?.date)}】嗎？`, () => {
      setEditDraft(prev => {
        if (!prev || prev.days.length <= 1) return prev;
        const nextDays = prev.days.filter((_, i) => i !== idx);
        setEditDayIdx(cur => Math.min(cur, nextDays.length - 1));
        return { ...prev, days: nextDays };
      });
    });
  };

  const handleSaveExamSchedule = (e) => {
    e.preventDefault();
    if (!editDraft || !onUpdateExamSchedule) return;
    const normalized = normalizeExamSchedule(editDraft);
    onUpdateExamSchedule(normalized);
    if (!normalized.days.some(d => d.id === selectedDayId)) {
      setSelectedDayId(normalized.days[0]?.id || '');
    }
    setManualPeriodNum(null);
    setShowEditModal(false);
    showToast(`✅ 已儲存【${classTitle}】段考考程並同步雲端！`);
  };

  const handleResetDefaultExam = () => {
    openConfirm('確定要將本班考程重設為預設範例（115.1 第 2 次定期考查 12/2–12/3）嗎？', () => {
      setEditDraft(JSON.parse(JSON.stringify(DEFAULT_EXAM_SCHEDULE)));
      setEditDayIdx(0);
      showToast('↩️ 已載入預設範例考程，請按「儲存考程」生效');
    });
  };

  const heroTheme = getPeriodCardTheme(displayPeriod, true);
  const heroDurMins = displayPeriod ? getExamDurationMins(displayPeriod.start, displayPeriod.end) : 0;
  const heroIsSpecial = isSpecialDurationPeriod(displayPeriod);
  const heroStatusText = isManualMode
    ? `手動檢視 · 第 ${manualPeriodNum} 節`
    : liveStatus.label;

  return (
    <div
      ref={boardContainerRef}
      className={
        isFullscreen
          ? 'fixed inset-0 z-[80] bg-[#F4F1EC] overflow-y-auto p-3 sm:p-4 flex flex-col gap-2.5'
          : 'space-y-2.5'
      }
    >
      {/* 1. 頂部控制列（免登入可切換日期、節次與全螢幕） */}
      <div className="bg-white rounded-2xl px-3.5 py-2 border border-[#DBD2C9] shadow-sm flex flex-col xl:flex-row xl:items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="px-2 py-0.5 rounded-full bg-[#5C7488] text-white text-xs font-black shrink-0">
              {classTitle}
            </span>
            <h2 className="text-base sm:text-lg font-black text-[#3F454A] truncate">
              📝 {schedule.title}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {schedule.days.map(day => {
              const active = day.id === selectedDay?.id;
              const hasWriting = day.periods.some(isSpecialDurationPeriod);
              return (
                <button
                  key={day.id}
                  type="button"
                  onClick={() => {
                    setSelectedDayId(day.id);
                    setManualPeriodNum(null);
                  }}
                  className={`px-2.5 py-1 rounded-xl text-xs font-black border-2 transition flex items-center gap-1 ${
                    active
                      ? 'bg-[#5C7488] text-white border-[#5C7488] shadow-sm'
                      : 'bg-[#FAF8F5] text-[#4A5056] border-[#DBD2C9] hover:border-[#7A848D]'
                  }`}
                >
                  <span>{formatExamDayShortLabel(day.date)}</span>
                  {day.date === todayStr && (
                    <span className={`px-1.5 py-0.5 rounded text-[10px] leading-none ${active ? 'bg-white/25 text-white' : 'bg-[#738A75] text-white'}`}>
                      今日
                    </span>
                  )}
                  {hasWriting && (
                    <span className={`px-1.5 py-0.5 rounded text-[10px] leading-none ${active ? 'bg-[#F5C55B] text-[#5C3D00]' : 'bg-[#FFF3CD] text-[#8C5B00] border border-[#E0A83B]'}`}>
                      含50分作文
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {isAdmin ? (
            <button
              type="button"
              onClick={openEditModal}
              className="px-3 py-1.5 rounded-xl bg-[#976666] hover:bg-[#7F5252] text-white font-black text-xs flex items-center gap-1 shadow-sm transition"
            >
              <Edit3 className="w-3.5 h-3.5" /> 編輯考程與注意事項
            </button>
          ) : (
            <span className="px-2.5 py-1.5 rounded-xl bg-[#F2EFEA] text-[#6B737B] border border-[#DBD2C9] font-bold text-xs flex items-center gap-1">
              <Lock className="w-3 h-3" /> 導師登入後可修改考程
            </span>
          )}
          {onGoToAttendance && !isFullscreen && (
            <button
              type="button"
              onClick={onGoToAttendance}
              className="px-3 py-1.5 rounded-xl bg-[#EEF2EE] hover:bg-[#DCE3DC] text-[#4F6151] border border-[#A9B7AA] font-black text-xs flex items-center gap-1 transition"
            >
              <Clock className="w-3.5 h-3.5" /> 回早自習點名調整
            </button>
          )}
          <button
            type="button"
            onClick={handleToggleFullscreen}
            className="px-3 py-1.5 rounded-xl bg-[#5C7488] hover:bg-[#4A6072] text-white font-black text-xs flex items-center gap-1 shadow-sm transition"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            {isFullscreen ? '退出全螢幕' : '全螢幕投影'}
          </button>
        </div>
      </div>

      {/* 2. 當日固定 7 節完整時程表（移至最上方，點擊任一節可切換大字預覽與該節請假名單） */}
      <div className="bg-white rounded-2xl p-2.5 sm:p-3 border border-[#DBD2C9] shadow-sm space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-black text-[#4A5056]">
            📅 {formatExamDayShortLabel(selectedDay?.date)} 完整 7 節考程表（點選節次卡片可切換顯示該節與該節請假名單）
          </span>
          {isManualMode && (
            <button
              type="button"
              onClick={() => setManualPeriodNum(null)}
              className="text-xs font-black text-[#5C7488] underline"
            >
              恢復自動跟隨時間
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
          {(selectedDay?.periods || []).map(p => {
            const theme = getPeriodCardTheme(p);
            const dur = getExamDurationMins(p.start, p.end);
            const isSpecial = isSpecialDurationPeriod(p);
            const isHighlighted = displayPeriod?.period === p.period;
            return (
              <button
                key={p.period}
                type="button"
                onClick={() => setManualPeriodNum(prev => (prev === p.period ? null : p.period))}
                className={`text-left rounded-xl border-2 p-2 transition flex flex-col justify-between gap-1 ${theme.box} ${
                  isHighlighted ? 'ring-4 ring-[#5C7488]/35 shadow-md scale-[1.01]' : 'hover:shadow-sm'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-black opacity-85">第 {p.period} 節</span>
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-black leading-none ${theme.badge}`}>
                    {theme.label}
                  </span>
                </div>
                <div className="text-base sm:text-lg font-black truncate leading-tight">
                  {p.subject || theme.label}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className="font-mono text-[11px] font-black opacity-85 whitespace-nowrap">
                    {p.start}–{p.end}
                  </span>
                  <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-black leading-none ${
                    isSpecial ? 'bg-[#C9821E] text-white' : 'bg-white/75 text-[#4A5056]'
                  }`}>
                    {isSpecial ? `⚠️ ${dur}分・不同` : `${dur}分`}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. 當日作文／50 分鐘時間不同醒目提醒條 */}
      {writingPeriodsInDay.length > 0 && (
        <div className="bg-[#FFF4D6] border-2 border-[#D99B26] rounded-xl px-3.5 py-1.5 text-[#6B4400] shadow-sm flex flex-wrap items-center gap-2 text-xs sm:text-sm font-black">
          <span className="px-2 py-0.5 rounded-md bg-[#C9821E] text-white text-[11px] sm:text-xs shrink-0">
            ⚠️ 時間不同提醒
          </span>
          <span>
            今日{' '}
            {writingPeriodsInDay
              .map(p => `第 ${p.period} 節「${p.subject}」為 ${getExamDurationMins(p.start, p.end)} 分鐘（${p.start} – ${p.end}）`)
              .join('、')}
            ，與一般 45 分鐘節次不同，請留意作答時間！
          </span>
        </div>
      )}

      {/* 4. 核心區（稍微縮小以配合一頁完整呈現）：左為目前節次與時間／右為應到實到與未到請假名單 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 flex-1 min-h-0">
        {/* 左側：節次與時鐘主看板 */}
        <div className={`lg:col-span-7 rounded-2xl border-[3px] p-3.5 sm:p-4 shadow-sm flex flex-col justify-between gap-2.5 ${heroTheme.box}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className={`px-2.5 py-0.5 rounded-full text-xs font-black ${heroTheme.badge}`}>
                {heroStatusText}
              </span>
              {isManualMode && (
                <button
                  type="button"
                  onClick={() => setManualPeriodNum(null)}
                  className="px-2 py-0.5 rounded-full bg-white/85 hover:bg-white text-[#4A5056] border border-black/15 text-[11px] font-black transition"
                >
                  切回自動判斷
                </button>
              )}
              {!isManualMode && liveStatus.state === 'break' && liveStatus.nextPeriod && (
                <span className="px-2 py-0.5 rounded-full bg-white/80 text-[#4A5056] text-[11px] font-black border border-black/10">
                  下一節預告
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 bg-white/80 border border-black/10 rounded-xl px-3 py-1 shadow-sm">
              <Clock className="w-4 h-4 opacity-75" />
              <span className="font-mono text-xl sm:text-2xl font-black tracking-wider leading-none">
                {timeHMS}
              </span>
            </div>
          </div>

          {/* 當前科目呈現（稍微縮小字級，維持投影清晰） */}
          <div className="text-center space-y-1.5 py-1 sm:py-2">
            {displayPeriod ? (
              <>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <span className="text-lg sm:text-xl font-black opacity-85">
                    第 {displayPeriod.period} 節
                  </span>
                  <span className={`px-2.5 py-0.5 rounded-full text-xs sm:text-sm font-black ${heroTheme.badge}`}>
                    {heroTheme.label}
                  </span>
                  {heroIsSpecial && (
                    <span className="px-2.5 py-0.5 rounded-full bg-[#C9821E] text-white text-xs sm:text-sm font-black shadow-sm">
                      ⚠️ {heroDurMins} 分鐘（時間不同）
                    </span>
                  )}
                </div>

                <div className="text-4xl sm:text-5xl xl:text-[54px] font-black tracking-wider leading-tight break-words">
                  {displayPeriod.subject || heroTheme.label}
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-0.5">
                  <span className="font-mono text-2xl sm:text-3xl xl:text-4xl font-black tracking-wide leading-tight">
                    {displayPeriod.start} – {displayPeriod.end}
                  </span>
                  <span className={`px-3 py-0.5 rounded-xl text-sm sm:text-base font-black border-2 ${
                    heroIsSpecial
                      ? 'bg-[#C9821E] text-white border-[#A86A14]'
                      : 'bg-white/80 border-black/15'
                  }`}>
                    共 {heroDurMins} 分鐘
                  </span>
                </div>

                {/* 平穩的剩餘時間顯示（不變色閃爍提醒、不放音效） */}
                {!isManualMode && isSelectedDayToday && (liveStatus.state === 'active' || liveStatus.state === 'break' || liveStatus.state === 'before') && (
                  <div className="max-w-md mx-auto pt-1 space-y-1">
                    <div className="flex items-center justify-between text-xs font-black opacity-80">
                      <span>
                        {liveStatus.state === 'active'
                          ? '距本節結束'
                          : liveStatus.state === 'break'
                          ? `距第 ${liveStatus.nextPeriod?.period} 節開始`
                          : '距第一節開始'}
                      </span>
                      <span className="font-mono text-sm sm:text-base">
                        {formatDurationCountdown(liveStatus.countdownSec)}
                      </span>
                    </div>
                    {liveStatus.state === 'active' && (
                      <div className="h-2 w-full rounded-full bg-black/10 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-current opacity-55 transition-all duration-1000"
                          style={{ width: `${liveStatus.progressPct}%` }}
                        />
                      </div>
                    )}
                  </div>
                )}

                {!isManualMode && isSelectedDayToday && liveStatus.state === 'after' && (
                  <div className="text-xs sm:text-sm font-black opacity-75 pt-0.5">
                    🎉 今日全部 7 節考程已結束
                  </div>
                )}
              </>
            ) : (
              <div className="text-xl font-black opacity-70">尚未設定節次資料</div>
            )}
          </div>

          {/* 考場注意事項（自訂文字區） */}
          <div className="bg-white/85 rounded-xl p-2.5 sm:p-3 border border-black/10 space-y-0.5">
            <div className="text-xs font-black opacity-80 flex items-center gap-1">
              <FileText className="w-3.5 h-3.5" /> 考場注意事項
            </div>
            <p className="text-xs sm:text-sm font-bold text-[#3F454A] whitespace-pre-wrap leading-snug">
              {schedule.notes?.trim() ? schedule.notes : '（導師登入後可於「編輯考程與注意事項」填寫提醒事項）'}
            </p>
          </div>
        </div>

        {/* 右側：應到／實到／尚未到校／請假名單（精簡高度） */}
        <div className="lg:col-span-5 bg-white rounded-2xl border-2 border-[#DBD2C9] p-3 sm:p-3.5 shadow-sm flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-1.5 pb-1.5 border-b border-[#EFECE6]">
            <div>
              <h3 className="text-sm sm:text-base font-black text-[#3F454A] flex items-center gap-1.5">
                <Users className="w-4 h-4 text-[#5C7488]" /> 應到／實到與缺席名單
              </h3>
              <div className="text-[11px] font-bold text-slate-500 flex flex-wrap items-center gap-1">
                <span>連動點名：{attendanceSourceDate}</span>
                <span>·</span>
                <span className="text-[#5C7488] font-black">
                  {attendancePeriodNum !== null ? `依第 ${attendancePeriodNum} 節判斷請假` : '顯示當日全部請假'}
                </span>
              </div>
            </div>
            {!isSelectedDayToday && (
              <button
                type="button"
                onClick={() => setUseTodayAttendance(v => !v)}
                className={`px-2 py-1 rounded-lg text-[11px] font-black border transition ${
                  useTodayAttendance
                    ? 'bg-[#5C7488] text-white border-[#5C7488]'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {useTodayAttendance ? '改回考日點名' : '改看今日點名'}
              </button>
            )}
          </div>

          {/* 4 大數據方塊 */}
          <div className="grid grid-cols-2 gap-2">
            <div className="bg-[#EDF1F4] border-2 border-[#99A8B5] rounded-xl p-2 text-center">
              <div className="text-xs font-black text-[#3F5364]">應到人數</div>
              <div className="text-2xl sm:text-3xl font-black text-[#2D3D4A] leading-tight font-mono">
                {attendanceSummary.totalCount}
              </div>
            </div>
            <div className="bg-[#EEF2EE] border-2 border-[#A9B7AA] rounded-xl p-2 text-center">
              <div className="text-xs font-black text-[#445746]">實到人數</div>
              <div className="text-2xl sm:text-3xl font-black text-[#2F4631] leading-tight font-mono">
                {attendanceSummary.presentCount}
              </div>
              {attendanceSummary.arrivedLateList.length > 0 && (
                <div className="text-[10px] font-bold text-[#4F6151] leading-none mt-0.5">
                  含已到校遲到 {attendanceSummary.arrivedLateList.length} 人
                </div>
              )}
            </div>
            <div className="bg-[#F5ECEC] border-2 border-[#C09D9B] rounded-xl p-2 text-center">
              <div className="text-xs font-black text-[#835555]">尚未到校</div>
              <div className="text-2xl sm:text-3xl font-black text-[#7A3F3F] leading-tight font-mono">
                {attendanceSummary.notArrivedList.length}
              </div>
            </div>
            <div className="bg-[#EFEFF2] border-2 border-[#B6B6C2] rounded-xl p-2 text-center">
              <div className="text-xs font-black text-[#545460]">
                {attendancePeriodNum !== null ? `第 ${attendancePeriodNum} 節請假` : '請假人數'}
              </div>
              <div className="text-2xl sm:text-3xl font-black text-[#4A4A55] leading-tight font-mono">
                {attendanceSummary.leaveList.length}
              </div>
            </div>
          </div>

          {/* 尚未到校名單（座號＋姓名） */}
          <div className="bg-[#FAF2F2] border border-[#E2CACA] rounded-xl p-2.5 space-y-1 max-h-24 overflow-y-auto">
            <div className="text-xs sm:text-sm font-black text-[#835555]">
              ⏳ 尚未到校名單（{attendanceSummary.notArrivedList.length} 人）
            </div>
            {attendanceSummary.notArrivedList.length === 0 ? (
              <div className="text-xs sm:text-sm font-bold text-[#4F6151]">🎉 目前無尚未到校同學</div>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {attendanceSummary.notArrivedList.map(({ student, reason }) => (
                  <span
                    key={student.id}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-[#C09D9B] text-[#6D3B3B] text-sm font-black shadow-sm"
                  >
                    <span>{student.number}號 {student.name}</span>
                    <span className="px-1 py-0.5 rounded bg-[#976666] text-white text-[10px] leading-none">
                      {reason}
                    </span>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* 請假名單（座號＋姓名） */}
          <div className="bg-[#F4F3F7] border border-[#D4D4DE] rounded-xl p-2.5 space-y-1 flex-1 max-h-28 overflow-y-auto">
            <div className="text-xs sm:text-sm font-black text-[#545460]">
              🏥 {attendancePeriodNum !== null ? `第 ${attendancePeriodNum} 節請假名單` : '當日請假名單'}（{attendanceSummary.leaveList.length} 人）
            </div>
            {attendanceSummary.leaveList.length === 0 ? (
              <div className="text-xs sm:text-sm font-bold text-slate-500">無請假同學</div>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {attendanceSummary.leaveList.map(({ student, label }) => (
                  <span
                    key={student.id}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-[#B6B6C2] text-[#4A4A55] text-sm font-black shadow-sm"
                  >
                    <span>{student.number}號 {student.name}</span>
                    <span className="px-1 py-0.5 rounded bg-[#8A8A96] text-white text-[10px] leading-none">
                      {label}
                    </span>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="text-[10px] font-bold text-slate-400 text-center leading-tight">
            如需調整出缺勤或補登到校時間，請至「早自習點名」頁面修改，本大屏會自動即時同步。
          </div>
        </div>
      </div>

      {/* 5. 導師專用：編輯考程與考場注意事項彈窗 */}
      {showEditModal && isAdmin && editDraft && (() => {
        const curDay = editDraft.days[editDayIdx] || editDraft.days[0];
        const safeDayIdx = curDay ? editDraft.days.indexOf(curDay) : 0;
        return (
          <div className="fixed inset-0 bg-slate-900/55 backdrop-blur-sm z-[95] flex items-center justify-center p-4">
            <form
              onSubmit={handleSaveExamSchedule}
              className="bg-white rounded-3xl p-5 sm:p-6 w-full max-w-4xl max-h-[92vh] overflow-y-auto shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <div>
                  <h3 className="text-lg font-black text-slate-800">
                    ✏️ 編輯【{classTitle}】段考考程（各班獨立儲存）
                  </h3>
                  <p className="text-xs font-bold text-slate-500">
                    固定 7 節；勾選「作文／寫作測驗」會自動切換為 50 分鐘並在教室大屏醒目標示時間不同。
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowEditModal(false)}
                  className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <label className="block text-xs">
                  <span className="font-black text-slate-700">段考標題</span>
                  <input
                    type="text"
                    required
                    value={editDraft.title}
                    onChange={e => setEditDraft(prev => ({ ...prev, title: e.target.value }))}
                    placeholder="例如：115 學年度第 1 學期 第 2 次定期考查"
                    className="mt-1 w-full border-2 border-slate-200 rounded-xl px-3 py-2 text-sm font-bold outline-none focus:border-[#5C7488]"
                  />
                </label>
                <label className="block text-xs">
                  <span className="font-black text-slate-700">考場注意事項（顯示於大屏下方）</span>
                  <textarea
                    rows="2"
                    value={editDraft.notes}
                    onChange={e => setEditDraft(prev => ({ ...prev, notes: e.target.value }))}
                    placeholder="例如：手機關機放走廊、2B鉛筆畫卡、不可提早交卷..."
                    className="mt-1 w-full border-2 border-slate-200 rounded-xl px-3 py-2 text-xs font-bold outline-none focus:border-[#5C7488]"
                  />
                </label>
              </div>

              {/* 日期分頁列 */}
              <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 p-2.5 rounded-2xl border border-slate-200">
                <div className="flex flex-wrap items-center gap-1.5">
                  {editDraft.days.map((d, idx) => (
                    <div key={d.id} className="inline-flex items-center">
                      <button
                        type="button"
                        onClick={() => setEditDayIdx(idx)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-black border transition ${
                          idx === safeDayIdx
                            ? 'bg-[#5C7488] text-white border-[#5C7488]'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        第 {idx + 1} 天：{formatExamDayShortLabel(d.date)}
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={handleAddExamDay}
                    className="px-2.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-black flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> 新增考試日
                  </button>
                </div>

                {curDay && (
                  <div className="flex items-center gap-2">
                    <label className="flex items-center gap-1.5 text-xs font-black text-slate-600">
                      <span>日期：</span>
                      <input
                        type="date"
                        required
                        value={curDay.date}
                        onChange={e => updateDraftDayDate(safeDayIdx, e.target.value)}
                        className="bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs font-black text-slate-800 outline-none"
                      />
                    </label>
                    {editDraft.days.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleDeleteExamDay(safeDayIdx)}
                        className="p-1.5 rounded-lg bg-rose-50 text-rose-600 border border-rose-200 hover:bg-rose-500 hover:text-white transition"
                        title="刪除此考試日"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* 固定 7 節逐節設定表 */}
              {curDay && (
                <div className="space-y-2">
                  {curDay.periods.map(p => {
                    const dur = getExamDurationMins(p.start, p.end);
                    const special = isSpecialDurationPeriod(p);
                    return (
                      <div
                        key={p.period}
                        className={`p-3 rounded-2xl border-2 grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center ${
                          special ? 'bg-[#FFF8E6] border-[#E0A83B]' : 'bg-slate-50/70 border-slate-200'
                        }`}
                      >
                        <div className="md:col-span-1 font-black text-sm text-slate-800">
                          第{p.period}節
                        </div>

                        <div className="md:col-span-2">
                          <select
                            value={p.type}
                            onChange={e => updateDraftPeriod(safeDayIdx, p.period, { type: e.target.value })}
                            className="w-full bg-white border border-slate-300 rounded-xl px-2 py-1.5 text-xs font-black text-slate-700 outline-none"
                          >
                            <option value="exam">📝 考試</option>
                            <option value="study">📖 自習</option>
                            <option value="class">🏫 正常上課</option>
                          </select>
                        </div>

                        <div className="md:col-span-3 space-y-1">
                          <input
                            type="text"
                            value={p.subject}
                            onChange={e => updateDraftPeriod(safeDayIdx, p.period, { subject: e.target.value })}
                            placeholder="科目（如：數學、自習）"
                            className="w-full bg-white border border-slate-300 rounded-xl px-2.5 py-1.5 text-xs font-black text-slate-800 outline-none focus:border-[#5C7488]"
                          />
                          <div className="flex flex-wrap gap-1">
                            {['自習', '國文', '英語', '數學', '自然', '社會', '寫作測驗'].map(sub => (
                              <button
                                key={sub}
                                type="button"
                                onClick={() =>
                                  updateDraftPeriod(safeDayIdx, p.period, {
                                    type: sub === '自習' ? 'study' : 'exam',
                                    subject: sub,
                                    isWriting: sub === '寫作測驗'
                                  })
                                }
                                className="px-1.5 py-0.5 rounded bg-white hover:bg-[#5C7488] hover:text-white border border-slate-200 text-[10px] font-bold text-slate-600 transition"
                              >
                                {sub}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="md:col-span-4 flex flex-wrap items-center gap-1.5 text-xs font-bold">
                          <input
                            type="time"
                            value={p.start}
                            onChange={e => updateDraftPeriod(safeDayIdx, p.period, { start: e.target.value })}
                            className="bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs font-black text-slate-800 outline-none"
                          />
                          <span>–</span>
                          <input
                            type="time"
                            value={p.end}
                            onChange={e => updateDraftPeriod(safeDayIdx, p.period, { end: e.target.value })}
                            className="bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs font-black text-slate-800 outline-none"
                          />
                          <span className={`px-2 py-0.5 rounded-full text-[11px] font-black ${
                            special ? 'bg-[#C9821E] text-white' : 'bg-white border border-slate-200 text-slate-600'
                          }`}>
                            {dur > 0 ? `${dur}分` : '時間有誤'}
                          </span>
                        </div>

                        <div className="md:col-span-2">
                          <label className="inline-flex items-center gap-1.5 text-[11px] font-black text-[#6B4400] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(p.isWriting)}
                              onChange={e => updateDraftPeriod(safeDayIdx, p.period, { isWriting: e.target.checked })}
                              className="w-4 h-4 accent-[#C9821E]"
                            />
                            <span>作文 50 分鐘提醒</span>
                          </label>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={handleResetDefaultExam}
                  className="px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-black text-xs flex items-center gap-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> 載入 115.1 預設範例
                </button>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShowEditModal(false)}
                    className="px-4 py-2 rounded-xl bg-slate-100 text-slate-600 font-bold text-sm"
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-[#5C7488] hover:bg-[#4A6072] text-white font-black text-sm flex items-center gap-1.5 shadow-sm"
                  >
                    <Save className="w-4 h-4" /> 儲存考程
                  </button>
                </div>
              </div>
            </form>
          </div>
        );
      })()}
    </div>
  );
}

// ============================================================================
// 主應用程式 (App)
// ============================================================================
export default function App() {
  const [dbStatus, setDbStatus] = useState('connecting');
  const [saveStatus, setSaveStatus] = useState('idle');

  const [activeDbSource, setActiveDbSource] = useState({
    label: `artifacts/${ENV_APP_ID}`,
    mode: 'artifacts',
    appId: ENV_APP_ID
  });
  const [dbScanResults, setDbScanResults] = useState([]);
  const [rawDocSummary, setRawDocSummary] = useState({ metaKeys: [], classKeys: [] });
  const [isScanningDb, setIsScanningDb] = useState(true);
  const [showDbModal, setShowDbModal] = useState(false);
  const [customAppIdInput, setCustomAppIdInput] = useState('');

  const [isAdmin, setIsAdmin] = useState(false);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [adminPassword, setAdminPassword] = useState('');
  const [superAdminPassword, setSuperAdminPassword] = useState('');
  const [classPasswords, setClassPasswords] = useState({});
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [loginRole, setLoginRole] = useState('teacher');
  const [loginClass, setLoginClass] = useState('803班');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [showChangeCredsModal, setShowChangeCredsModal] = useState(false);
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [showChangeSuperPwdModal, setShowChangeSuperPwdModal] = useState(false);
  const [newSuperPwdInput, setNewSuperPwdInput] = useState('');

  // 各班獨立輔導紀錄二級密碼
  const [globalCounselingPassword, setGlobalCounselingPassword] = useState('');
  const [classCounselingPasswords, setClassCounselingPasswords] = useState({});
  const [isCounselingUnlocked, setIsCounselingUnlocked] = useState(false);
  const [counselUnlockInput, setCounselUnlockInput] = useState('');
  const [counselUnlockError, setCounselUnlockError] = useState('');
  const [showChangeCounselPwdModal, setShowChangeCounselPwdModal] = useState(false);
  const [newCounselPwdInput, setNewCounselPwdInput] = useState('');

  const initialPrefClass = useMemo(() => getInitialPreferredClass(), []);
  const [classes, setClasses] = useState(() =>
    initialPrefClass && !DEFAULT_CLASSES.includes(initialPrefClass)
      ? [initialPrefClass, ...DEFAULT_CLASSES]
      : DEFAULT_CLASSES
  );
  const [deletedClasses, setDeletedClasses] = useState([]);
  const [showClassManagerModal, setShowClassManagerModal] = useState(false);
  const [currentClass, setCurrentClass] = useState(() => initialPrefClass || '803班');
  const [activeTab, setActiveTab] = useState('attendance');

  const isClassDataReadyRef = useRef(false);
  const isRemoteUpdateRef = useRef(false);
  const cloudClassDocsRef = useRef([]);
  const deletedClassesRef = useRef([]);

  const [students, setStudents] = useState(SAMPLE_STUDENTS);
  const [layout, setLayout] = useState(DEFAULT_LAYOUT);
  const [seats, setSeats] = useState(() => {
    const arr = Array(36).fill(null);
    SAMPLE_STUDENTS.forEach((s, i) => { arr[i] = s.number; });
    return arr;
  });
  const [lockedSeats, setLockedSeats] = useState([]);
  const [enemies, setEnemies] = useState({});
  const [savedSeatLayouts, setSavedSeatLayouts] = useState([]);
  const [attendanceSeatLayoutId, setAttendanceSeatLayoutId] = useState(null);
  const [roles, setRoles] = useState(DEFAULT_ROLES);
  const [sweeps, setSweeps] = useState(DEFAULT_SWEEPS);
  const [counselingRecords, setCounselingRecords] = useState([]);
  const [attendanceData, setAttendanceData] = useState({ records: {}, stats: {} });
  const [lineConfig, setLineConfig] = useState({ gasUrl: '', autoNotifyOnArrive: true });
  const [examSchedule, setExamSchedule] = useState(DEFAULT_EXAM_SCHEDULE);

  const [toastMsg, setToastMsg] = useState('');
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, msg: '', onConfirm: null });
  const [promptModal, setPromptModal] = useState({ isOpen: false, title: '', value: '', placeholder: '', onConfirm: null });

  const [seatToolMode, setSeatToolMode] = useState('assign');
  const [selectedStudentNum, setSelectedStudentNum] = useState(null);
  const [selectedSeatIdx, setSelectedSeatIdx] = useState(null);

  const [roleSubTab, setRoleSubTab] = useState('cadre');
  const [selectedRoleStudent, setSelectedRoleStudent] = useState(null);
  const [keepRoleStudentSelected, setKeepRoleStudentSelected] = useState(true);

  const [studentModal, setStudentModal] = useState(null);
  const [showBatchImport, setShowBatchImport] = useState(false);
  const [batchText, setBatchText] = useState('');

  const [counselStudent, setCounselStudent] = useState(null);
  const [counselFilter, setCounselFilter] = useState('全部');
  const [editingCounselId, setEditingCounselId] = useState(null);
  const [counselForm, setCounselForm] = useState({
    date: getTodayStr(), type: '日常', content: '', action: '', related: [], studentNum: null
  });

  const [printMode, setPrintMode] = useState('seating');
  const [printTeacherView, setPrintTeacherView] = useState(false);
  const [customPrintTitle, setCustomPrintTitle] = useState('臺北市立中山國中 803班');
  const [printDate, setPrintDate] = useState(new Date().toLocaleDateString('zh-TW'));

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3000);
  };
  const openConfirm = (msg, onConfirm) => setConfirmModal({ isOpen: true, msg, onConfirm });
  const openPrompt = (title, defaultVal, onConfirm, placeholder = '') =>
    setPromptModal({ isOpen: true, title, value: defaultVal || '', placeholder, onConfirm });

  const currentCounselingPassword = classCounselingPasswords[currentClass] || globalCounselingPassword || '';

  useEffect(() => {
    if (!currentClass) return;
    try {
      window.localStorage.setItem(LAST_CLASS_STORAGE_KEY, currentClass);
      const url = new URL(window.location.href);
      if (url.searchParams.get('class') !== currentClass) {
        url.searchParams.set('class', currentClass);
        window.history.replaceState({}, '', url.toString());
      }
    } catch (_) {}
  }, [currentClass]);

  const handleCopyClassLink = async (targetCls = currentClass) => {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('class', targetCls);
      const shareUrl = url.toString();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        const ta = document.createElement('textarea');
        ta.value = shareUrl;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      showToast(`🔗 已複製【${targetCls}】專屬網址！傳給該班老師即可直接開啟該班`);
    } catch (_) {
      showToast(`請複製網址列連結（含 ?class=${targetCls}）分享給該班老師`);
    }
  };

  // --------------------------------------------------------------------------
  // Firebase 自動掃描舊資料路徑與即時監聽
  // --------------------------------------------------------------------------
  const scanCloudSources = async () => {
    if (!db) {
      setDbStatus('local');
      setIsScanningDb(false);
      isClassDataReadyRef.current = true;
      return;
    }
    setIsScanningDb(true);
    try {
      if (auth) {
        await signInAnonymously(auth).catch(() => {});
      }

      const rawCandidates = [
        { label: `artifacts/${ENV_APP_ID}`, mode: 'artifacts', appId: ENV_APP_ID },
        { label: 'artifacts/homeroom-affairs-db', mode: 'artifacts', appId: 'homeroom-affairs-db' },
        { label: 'artifacts/default-app-id', mode: 'artifacts', appId: 'default-app-id' },
        { label: 'artifacts/teacher-class-manager', mode: 'artifacts', appId: 'teacher-class-manager' },
        { label: '根目錄 (classData)', mode: 'root', appId: 'root' }
      ];
      const seen = new Set();
      const candidates = rawCandidates.filter(c => {
        const k = `${c.mode}:${c.appId}`;
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });

      const results = [];
      for (const cand of candidates) {
        try {
          const snap = await getDocs(getClassCollectionRef(cand));
          const classDocs = [];
          let totalStudents = 0;
          let totalCounsel = 0;
          snap.forEach(d => {
            const data = d.data() || {};
            const stuCount = ensureArray(data.students).length || ensureArray(data.mockStudents).length;
            const counselCount = extractAllCounselingRecords(data, extractNum).length;
            totalStudents += stuCount;
            totalCounsel += counselCount;
            classDocs.push({ name: d.id, stuCount, counselCount });
          });
          results.push({ ...cand, classDocs, totalStudents, totalCounsel, error: '' });
        } catch (err) {
          results.push({ ...cand, classDocs: [], totalStudents: 0, totalCounsel: 0, error: err?.message || '讀取失敗' });
        }
      }

      setDbScanResults(results);

      const best = [...results].sort((a, b) =>
        ((b.totalStudents + b.totalCounsel) - (a.totalStudents + a.totalCounsel)) ||
        (b.classDocs.length - a.classDocs.length)
      )[0];
      if (best && (best.totalStudents > 0 || best.totalCounsel > 0 || best.classDocs.length > 0)) {
        const chosenSource = { label: best.label, mode: best.mode, appId: best.appId };
        setActiveDbSource(chosenSource);
        let hiddenSet = new Set();
        let metaList = [];
        try {
          const metaSnap = await getDoc(getMetaRef(chosenSource));
          if (metaSnap.exists()) {
            const md = metaSnap.data() || {};
            metaList = ensureArray(md.classes).map(sanitizeStr).filter(Boolean);
            hiddenSet = new Set(ensureArray(md.deletedClasses).map(sanitizeStr).filter(Boolean));
          }
        } catch (_) {}
        const pref = getInitialPreferredClass();
        const foundNames = best.classDocs.map(x => x.name).filter(n => !hiddenSet.has(n));
        cloudClassDocsRef.current = best.classDocs.map(x => x.name);
        deletedClassesRef.current = Array.from(hiddenSet);
        let finalList = Array.from(new Set([...metaList, ...foundNames])).filter(n => n && !hiddenSet.has(n));
        if (pref && !hiddenSet.has(pref) && !finalList.includes(pref)) {
          finalList = [pref, ...finalList];
        }
        if (finalList.length > 0) {
          setClasses(finalList);
          setCurrentClass(pref && !hiddenSet.has(pref) ? pref : finalList[0]);
        }
        setDbStatus('connected');
      } else {
        setDbStatus(results.some(r => !r.error) ? 'connected' : 'local');
      }
    } catch (e) {
      console.warn('Cloud scan error:', e);
      setDbStatus('local');
    } finally {
      setIsScanningDb(false);
    }
  };

  useEffect(() => {
    scanCloudSources();
  }, []);

  useEffect(() => {
    if (!db || isScanningDb) return;
    const metaRef = getMetaRef(activeDbSource);
    const unsub = onSnapshot(metaRef, (snap) => {
      setDbStatus('connected');
      if (snap.exists()) {
        const data = snap.data() || {};
        setRawDocSummary(prev => ({ ...prev, metaKeys: Object.keys(data) }));
        const delList = ensureArray(data.deletedClasses).map(sanitizeStr).filter(Boolean);
        deletedClassesRef.current = delList;
        setDeletedClasses(delList);
        const delSet = new Set(delList);
        const list = ensureArray(data.classes).map(sanitizeStr).filter(c => c && !delSet.has(c));
        const discovered = cloudClassDocsRef.current.filter(c => c && !delSet.has(c));
        const pref = getInitialPreferredClass();
        const mergedList = Array.from(
          new Set([
            ...(pref && !delSet.has(pref) ? [pref] : []),
            ...list,
            ...discovered
          ])
        );
        if (mergedList.length > 0) {
          setClasses(mergedList);
          setCurrentClass(prev => (mergedList.includes(prev) ? prev : mergedList[0]));
        }
        const globalPwd = data.password ?? data.adminPassword ?? data.passcode ?? data.pin ?? data.adminCreds?.password;
        if (globalPwd !== undefined && globalPwd !== null && String(globalPwd).trim() !== '') {
          setAdminPassword(String(globalPwd));
        }
        if (data.superAdminPassword !== undefined && data.superAdminPassword !== null && String(data.superAdminPassword).trim() !== '') {
          setSuperAdminPassword(String(data.superAdminPassword));
        }
        if (data.counselingPassword !== undefined && data.counselingPassword !== null && String(data.counselingPassword).trim() !== '') {
          setGlobalCounselingPassword(String(data.counselingPassword));
        }
        if (data.classCounselingPasswords && typeof data.classCounselingPasswords === 'object') {
          const mergedCounselPwds = {};
          Object.entries(data.classCounselingPasswords).forEach(([k, v]) => {
            if (v !== undefined && v !== null && String(v).trim() !== '') {
              mergedCounselPwds[k] = String(v);
            }
          });
          if (Object.keys(mergedCounselPwds).length > 0) {
            setClassCounselingPasswords(prev => ({ ...prev, ...mergedCounselPwds }));
          }
        }
        const mergedClassPwds = {};
        [data.passwords, data.classPasswords, data.passcodes, data.pins].forEach(obj => {
          if (obj && typeof obj === 'object') {
            Object.entries(obj).forEach(([k, v]) => {
              if (v !== undefined && v !== null && String(v).trim() !== '') {
                mergedClassPwds[k] = String(v);
              }
            });
          }
        });
        if (Object.keys(mergedClassPwds).length > 0) {
          setClassPasswords(prev => ({ ...prev, ...mergedClassPwds }));
        }
      } else {
        setDoc(metaRef, { classes: DEFAULT_CLASSES }, { merge: true }).catch(() => {});
      }
    }, (err) => {
      console.warn('Meta read error:', err);
      setDbStatus('local');
      isClassDataReadyRef.current = true;
    });
    return () => unsub();
  }, [activeDbSource, isScanningDb]);

  useEffect(() => {
    if (!db || isScanningDb) return;
    const colRef = getClassCollectionRef(activeDbSource);
    const unsub = onSnapshot(colRef, (snap) => {
      const docNames = snap.docs.map(d => sanitizeStr(d.id)).filter(Boolean);
      cloudClassDocsRef.current = docNames;
      const delSet = new Set(deletedClassesRef.current);
      const validDocs = docNames.filter(n => !delSet.has(n));
      if (validDocs.length > 0) {
        setClasses(prev => {
          const merged = Array.from(new Set([...prev.filter(c => !delSet.has(c)), ...validDocs]));
          return merged.length === prev.length && merged.every((v, i) => v === prev[i]) ? prev : merged;
        });
      }
    }, (err) => {
      console.warn('Class collection watch error:', err);
    });
    return () => unsub();
  }, [activeDbSource, isScanningDb]);

  useEffect(() => {
    setCustomPrintTitle(`臺北市立中山國中 ${currentClass}`);
    setIsCounselingUnlocked(false);
    setCounselUnlockInput('');
    setCounselUnlockError('');
    if (!db || isScanningDb) return;
    isClassDataReadyRef.current = false;

    const classRef = getClassDocRef(activeDbSource, currentClass);
    const unsub = onSnapshot(classRef, async (snap) => {
      setDbStatus('connected');
      isRemoteUpdateRef.current = true;

      if (snap.exists()) {
        const d = snap.data() || {};
        setRawDocSummary(prev => ({
          ...prev,
          classKeys: Object.keys(d).map(k => {
            const v = d[k];
            const info = Array.isArray(v) ? `陣列(${v.length})` : (v && typeof v === 'object' ? `物件(${Object.keys(v).length}鍵)` : typeof v);
            return `${k}: ${info}`;
          })
        }));

        const docPwd = d.password ?? d.passcode ?? d.pin ?? d.loginPassword;
        if (docPwd !== undefined && docPwd !== null && String(docPwd).trim() !== '') {
          setClassPasswords(prev => ({ ...prev, [currentClass]: String(docPwd) }));
        }
        if (d.counselingPassword !== undefined && d.counselingPassword !== null && String(d.counselingPassword).trim() !== '') {
          setClassCounselingPasswords(prev => ({ ...prev, [currentClass]: String(d.counselingPassword) }));
        }

        const rawStu = ensureArray(d.students).length > 0 ? ensureArray(d.students) : ensureArray(d.mockStudents);
        const parsedStudents = rawStu.map(s => ({
          id: s.id || String(s.number),
          number: Number(s.number),
          name: sanitizeStr(s.name),
          gender: s.gender === '男' || s.gender === '女' ? s.gender : (Number(s.number) <= 20 ? '女' : '男'),
          birthday: sanitizeStr(s.birthday),
          studentPhone: sanitizeStr(s.studentPhone),
          parentPhone: sanitizeStr(s.parentPhone || s.parentPhone1),
          parentLineId: sanitizeStr(s.parentLineId || s.parentLineUserId || s.lineUserId || s.lineId),
          address: sanitizeStr(s.address),
          note: sanitizeStr(s.note)
        }));
        setStudents(parsedStudents);

        const idToNum = {};
        const nameToNum = {};
        parsedStudents.forEach(s => {
          idToNum[String(s.id)] = s.number;
          if (s.name) nameToNum[s.name.trim()] = s.number;
        });
        const resolveSeatNum = (val) => {
          if (val === null || val === undefined || val === '') return null;
          if (typeof val === 'object') {
            if (val.number !== undefined) return extractNum(val.number);
            if (val.id !== undefined && idToNum[String(val.id)] !== undefined) return idToNum[String(val.id)];
            if (val.name && nameToNum[String(val.name).trim()] !== undefined) return nameToNum[String(val.name).trim()];
          }
          const str = String(val).trim();
          if (idToNum[str] !== undefined) return idToNum[str];
          if (nameToNum[str] !== undefined) return nameToNum[str];
          const directNum = extractNum(str);
          if (directNum !== null) return directNum;
          for (const [stuName, num] of Object.entries(nameToNum)) {
            if (stuName.length >= 2 && str.includes(stuName)) return num;
          }
          const leadingMatch = str.match(/^0*(\d{1,2})(?:號|\s|$)/);
          if (leadingMatch) return Number(leadingMatch[1]);
          return null;
        };

        const loadedLayout = d.layout || DEFAULT_LAYOUT;
        setLayout(loadedLayout);
        const total = (loadedLayout.gridRows || 6) * (loadedLayout.gridCols || 6);
        const rawSeats = ensureArray(d.seats);
        setSeats(rawSeats.length === total ? rawSeats.map(resolveSeatNum) : Array(total).fill(null));
        setLockedSeats(ensureArray(d.lockedSeats));
        setEnemies(d.enemies && typeof d.enemies === 'object' ? d.enemies : {});
        setSavedSeatLayouts(ensureArray(d.savedSeatLayouts));
        setAttendanceSeatLayoutId(d.attendanceSeatLayoutId || null);

        let loadedRoles = ensureArray(d.roles);
        if (loadedRoles.length === 0 && (d.cadres || d.reps)) {
          loadedRoles = [
            ...ensureArray(d.cadres).map((r, i) => ({ ...r, id: r.id || `c-${i}`, type: '幹部' })),
            ...ensureArray(d.reps).map((r, i) => ({ ...r, id: r.id || `r-${i}`, type: '小老師' }))
          ];
        }
        setRoles(loadedRoles.length > 0 ? loadedRoles : DEFAULT_ROLES);
        setSweeps(ensureArray(d.sweeps).length > 0 ? ensureArray(d.sweeps) : DEFAULT_SWEEPS);

        let subColRecords = [];
        try {
          for (const subName of ['counselingRecords', 'counseling', 'counselingLogs']) {
            const subSnap = await getDocs(collection(classRef, subName));
            subSnap.forEach(sd => subColRecords.push({ id: sd.id, ...(sd.data() || {}) }));
          }
        } catch (_) {}

        const mergedCounseling = extractAllCounselingRecords(d, resolveSeatNum, subColRecords);
        setCounselingRecords(mergedCounseling);
        setAttendanceData(d.attendanceData && typeof d.attendanceData === 'object' ? d.attendanceData : { records: {}, stats: {} });
        setLineConfig(d.lineConfig && typeof d.lineConfig === 'object' ? d.lineConfig : { gasUrl: '', autoNotifyOnArrive: true });
        setExamSchedule(d.examSchedule && typeof d.examSchedule === 'object' ? normalizeExamSchedule(d.examSchedule) : DEFAULT_EXAM_SCHEDULE);
      } else {
        setRawDocSummary(prev => ({ ...prev, classKeys: [] }));
        setStudents([]);
        setLayout(DEFAULT_LAYOUT);
        setSeats(Array(36).fill(null));
        setLockedSeats([]);
        setEnemies({});
        setSavedSeatLayouts([]);
        setAttendanceSeatLayoutId(null);
        setRoles(DEFAULT_ROLES);
        setSweeps(DEFAULT_SWEEPS);
        setCounselingRecords([]);
        setAttendanceData({ records: {}, stats: {} });
        setLineConfig({ gasUrl: '', autoNotifyOnArrive: true });
        setExamSchedule(DEFAULT_EXAM_SCHEDULE);
      }

      isClassDataReadyRef.current = true;
      setTimeout(() => { isRemoteUpdateRef.current = false; }, 200);
    }, (err) => {
      console.warn('Class read error:', err);
      setDbStatus('local');
      isClassDataReadyRef.current = true;
    });

    return () => unsub();
  }, [activeDbSource, isScanningDb, currentClass]);

  useEffect(() => {
    if (!db || isScanningDb || !isClassDataReadyRef.current || isRemoteUpdateRef.current) return;
    setSaveStatus('saving');
    const timer = setTimeout(() => {
      const classRef = getClassDocRef(activeDbSource, currentClass);
      setDoc(classRef, {
        students, layout, seats, lockedSeats, enemies,
        savedSeatLayouts, attendanceSeatLayoutId, roles, sweeps, counselingRecords, attendanceData, lineConfig, examSchedule
      }, { merge: true })
        .then(() => setSaveStatus('saved'))
        .catch(() => setDbStatus('local'));
    }, 900);
    return () => clearTimeout(timer);
  }, [activeDbSource, isScanningDb, currentClass, students, layout, seats, lockedSeats, enemies, savedSeatLayouts, attendanceSeatLayoutId, roles, sweeps, counselingRecords, attendanceData, lineConfig, examSchedule]);

  const sortedStudents = useMemo(
    () => [...students].sort((a, b) => Number(a.number) - Number(b.number)),
    [students]
  );

  const activeAttendanceSeating = useMemo(() => {
    if (attendanceSeatLayoutId) {
      const found = savedSeatLayouts.find(x => x.id === attendanceSeatLayoutId);
      if (found) {
        return {
          seats: ensureArray(found.seats),
          blockedSeats: ensureArray(found.layout?.blockedSeats),
          gridCols: found.layout?.gridCols || 6,
          label: `指定：${found.name}`
        };
      }
    }
    return {
      seats,
      blockedSeats: layout.blockedSeats || [],
      gridCols: layout.gridCols || 6,
      label: '最新座位表'
    };
  }, [attendanceSeatLayoutId, savedSeatLayouts, seats, layout]);

  const handleLoginSubmit = async (e) => {
    e.preventDefault();

    if (loginRole === 'superAdmin') {
      const expectedSuperPwd = superAdminPassword || DEFAULT_SUPER_ADMIN_PASSWORD;
      if (loginPassword.trim() === String(expectedSuperPwd)) {
        setIsSuperAdmin(true);
        setIsAdmin(true);
        setShowLoginModal(false);
        setLoginPassword('');
        setLoginError('');
        showToast('👑 已登入系統管理員模式！可自由設定與管理所有班級');
      } else {
        setLoginError('系統管理員密碼錯誤！');
      }
      return;
    }

    const targetClass = loginClass || currentClass;
    const validPasswords = new Set();

    if (classPasswords[targetClass]) validPasswords.add(String(classPasswords[targetClass]));
    if (adminPassword) validPasswords.add(String(adminPassword));

    if (db && !classPasswords[targetClass]) {
      try {
        const snap = await getDoc(getClassDocRef(activeDbSource, targetClass));
        if (snap.exists()) {
          const d = snap.data() || {};
          const docPwd = d.password ?? d.passcode ?? d.pin ?? d.loginPassword;
          if (docPwd !== undefined && docPwd !== null && String(docPwd).trim() !== '') {
            validPasswords.add(String(docPwd));
            setClassPasswords(prev => ({ ...prev, [targetClass]: String(docPwd) }));
          }
        }
      } catch (_) {}
    }

    if (validPasswords.size === 0) {
      validPasswords.add(DEFAULT_ADMIN_PASSWORD);
    }

    if (validPasswords.has(loginPassword.trim())) {
      if (targetClass !== currentClass) setCurrentClass(targetClass);
      setIsSuperAdmin(false);
      setIsAdmin(true);
      setShowLoginModal(false);
      setLoginPassword('');
      setLoginError('');
      showToast(`🔓 已登入【${targetClass}】導師後台！`);
    } else {
      setLoginError('密碼錯誤！若不確定舊密碼或換了資料庫路徑，可點右上角「雲端已連線」檢查。');
    }
  };

  const handleLogoutAdmin = () => {
    setIsAdmin(false);
    setIsSuperAdmin(false);
    setIsCounselingUnlocked(false);
    if (activeTab !== 'exam' && activeTab !== 'collection') setActiveTab('attendance');
    showToast('🔒 已鎖定回公開檢視模式');
  };

  const handleClassSelectChange = (nextClass) => {
    if (nextClass === currentClass) return;
    setCurrentClass(nextClass);
    if (isAdmin && !isSuperAdmin) {
      setIsAdmin(false);
      setIsCounselingUnlocked(false);
      if (activeTab !== 'exam' && activeTab !== 'collection') setActiveTab('attendance');
      showToast(`🔒 已切換至【${nextClass}】，請重新登入該班導師後台`);
    }
  };

  const handleSaveSuperAdminPwd = (e) => {
    e.preventDefault();
    const pwd = newSuperPwdInput.trim();
    if (!pwd) return;
    setSuperAdminPassword(pwd);
    if (db) {
      setDoc(getMetaRef(activeDbSource), { superAdminPassword: pwd }, { merge: true }).catch(() => {});
    }
    setNewSuperPwdInput('');
    setShowChangeSuperPwdModal(false);
    showToast('✅ 已更新系統管理員密碼並同步雲端');
  };

  const handleSetClassPasswordByAdmin = (targetCls) => {
    if (!isSuperAdmin) return;
    openPrompt(`設定【${targetCls}】的導師登入密碼：`, '', (val) => {
      const pwd = val.trim();
      if (!pwd) return;
      setClassPasswords(prev => ({ ...prev, [targetCls]: pwd }));
      if (db) {
        setDoc(getClassDocRef(activeDbSource, targetCls), { password: pwd }, { merge: true }).catch(() => {});
        setDoc(getMetaRef(activeDbSource), { classPasswords: { [targetCls]: pwd } }, { merge: true }).catch(() => {});
      }
      showToast(`🔑 已更新【${targetCls}】導師密碼`);
    }, '請輸入新的班級密碼');
  };

  const handleSetClassCounselingPasswordByAdmin = (targetCls) => {
    if (!isSuperAdmin) return;
    openPrompt(`設定【${targetCls}】的專屬輔導紀錄二級密碼：`, '', (val) => {
      const pwd = val.trim();
      if (!pwd) return;
      setClassCounselingPasswords(prev => ({ ...prev, [targetCls]: pwd }));
      if (db) {
        setDoc(getClassDocRef(activeDbSource, targetCls), { counselingPassword: pwd }, { merge: true }).catch(() => {});
        setDoc(getMetaRef(activeDbSource), { classCounselingPasswords: { [targetCls]: pwd } }, { merge: true }).catch(() => {});
      }
      showToast(`🛡️ 已更新【${targetCls}】專屬輔導紀錄密碼（不影響其他班級）`);
    }, '請輸入該班專屬輔導二級密碼');
  };

  const handleSaveNewCreds = (e) => {
    e.preventDefault();
    const pwd = newPasswordInput.trim();
    if (!pwd) return;
    setClassPasswords(prev => ({ ...prev, [currentClass]: pwd }));
    if (db) {
      setDoc(getClassDocRef(activeDbSource, currentClass), { password: pwd }, { merge: true }).catch(() => {});
      setDoc(getMetaRef(activeDbSource), { classPasswords: { [currentClass]: pwd } }, { merge: true }).catch(() => {});
    }
    setNewPasswordInput('');
    setShowChangeCredsModal(false);
    showToast(`✅ 已更新【${currentClass}】導師密碼`);
  };

  const handleUnlockCounseling = (e) => {
    e.preventDefault();
    const expected = currentCounselingPassword || DEFAULT_COUNSELING_PASSWORD;
    if (counselUnlockInput.trim() === String(expected)) {
      setIsCounselingUnlocked(true);
      setCounselUnlockInput('');
      setCounselUnlockError('');
      showToast(`🔓 已解鎖【${currentClass}】學生輔導紀錄`);
    } else {
      setCounselUnlockError(`【${currentClass}】輔導紀錄二級密碼錯誤，請重新輸入`);
    }
  };

  const handleSaveNewCounselPwd = (e) => {
    e.preventDefault();
    const pwd = newCounselPwdInput.trim();
    if (!pwd) return;
    setClassCounselingPasswords(prev => ({ ...prev, [currentClass]: pwd }));
    if (db) {
      setDoc(
        getMetaRef(activeDbSource),
        { classCounselingPasswords: { [currentClass]: pwd } },
        { merge: true }
      ).catch(() => {});
      setDoc(
        getClassDocRef(activeDbSource, currentClass),
        { counselingPassword: pwd },
        { merge: true }
      ).catch(() => {});
    }
    setNewCounselPwdInput('');
    setShowChangeCounselPwdModal(false);
    showToast(`✅ 已更新【${currentClass}】專屬輔導紀錄二級密碼（不影響其他班級）`);
  };

  const verifyCurrentPassword = (pwd) => {
    const valid = new Set();
    if (classPasswords[currentClass]) valid.add(String(classPasswords[currentClass]));
    if (adminPassword) valid.add(String(adminPassword));
    if (valid.size === 0) valid.add(DEFAULT_ADMIN_PASSWORD);
    valid.add(String(superAdminPassword || DEFAULT_SUPER_ADMIN_PASSWORD));
    return valid.has(String(pwd));
  };

  const handleSyncCloudClasses = async () => {
    if (!isSuperAdmin) {
      showToast('🔒 僅系統管理員可執行此操作');
      return;
    }
    if (!db) {
      showToast('⚠️ 目前為本機模式，無法掃描雲端班級');
      return;
    }
    try {
      const snap = await getDocs(getClassCollectionRef(activeDbSource));
      const docNames = snap.docs.map(d => sanitizeStr(d.id)).filter(Boolean);
      cloudClassDocsRef.current = docNames;
      const delSet = new Set(deletedClassesRef.current);
      const merged = Array.from(new Set([...classes, ...docNames])).filter(c => c && !delSet.has(c));
      setClasses(merged);
      await setDoc(getMetaRef(activeDbSource), { classes: merged }, { merge: true }).catch(() => {});
      showToast(`✅ 已同步雲端所有班級（共 ${merged.length} 個班級）`);
    } catch (err) {
      console.warn('Sync cloud classes error:', err);
      showToast('❌ 同步雲端班級失敗，請稍後再試');
    }
  };

  const handleAddClass = () => {
    if (!isSuperAdmin) {
      showToast('🔒 僅系統管理員可新增班級');
      return;
    }
    openPrompt('請輸入新班級名稱（例如：804班）', '', (name) => {
      const clean = name.trim();
      if (!clean) return;
      if (classes.includes(clean)) { showToast('❌ 此班級已存在'); return; }
      const next = [...classes, clean];
      const nextDeleted = deletedClasses.filter(c => c !== clean);
      setClasses(next);
      setDeletedClasses(nextDeleted);
      setCurrentClass(clean);
      if (db) {
        setDoc(getMetaRef(activeDbSource), { classes: next, deletedClasses: nextDeleted }, { merge: true }).catch(() => {});
      }
      showToast(`✅ 已新增並切換至【${clean}】`);
    }, '例如：804班');
  };

  const handleRenameClass = (oldName) => {
    if (!isSuperAdmin) {
      showToast('🔒 僅系統管理員可修改班級名稱');
      return;
    }
    openPrompt(`重新命名班級【${oldName}】為：`, oldName, async (newNameRaw) => {
      const newName = newNameRaw.trim();
      if (!newName || newName === oldName) return;
      if (classes.includes(newName)) {
        showToast(`❌ 班級【${newName}】已存在，請使用其他名稱`);
        return;
      }

      const nextClasses = classes.map(c => (c === oldName ? newName : c));
      const nextDeleted = deletedClasses.filter(c => c !== newName);
      const oldPwd = classPasswords[oldName];
      const nextClassPwds = { ...classPasswords };
      if (oldPwd !== undefined) {
        nextClassPwds[newName] = oldPwd;
        delete nextClassPwds[oldName];
      }
      const oldCounselPwd = classCounselingPasswords[oldName];
      const nextCounselPwds = { ...classCounselingPasswords };
      if (oldCounselPwd !== undefined) {
        nextCounselPwds[newName] = oldCounselPwd;
        delete nextCounselPwds[oldName];
      }

      isClassDataReadyRef.current = false;
      try {
        if (db) {
          const oldRef = getClassDocRef(activeDbSource, oldName);
          const newRef = getClassDocRef(activeDbSource, newName);
          const oldSnap = await getDoc(oldRef);
          let payload = oldSnap.exists() ? { ...oldSnap.data() } : {};
          if (oldName === currentClass) {
            payload = {
              ...payload,
              students, layout, seats, lockedSeats, enemies,
              savedSeatLayouts, attendanceSeatLayoutId, roles, sweeps, counselingRecords, attendanceData, lineConfig, examSchedule
            };
          }
          if (oldPwd !== undefined) payload.password = oldPwd;
          if (oldCounselPwd !== undefined) payload.counselingPassword = oldCounselPwd;

          await setDoc(newRef, payload, { merge: true });
          await setDoc(getMetaRef(activeDbSource), {
            classes: nextClasses,
            deletedClasses: nextDeleted,
            classPasswords: nextClassPwds,
            classCounselingPasswords: nextCounselPwds
          }, { merge: true });
          await deleteDoc(oldRef).catch(() => {});
        }

        setClasses(nextClasses);
        setDeletedClasses(nextDeleted);
        setClassPasswords(nextClassPwds);
        setClassCounselingPasswords(nextCounselPwds);
        if (currentClass === oldName) {
          setCurrentClass(newName);
        }
        showToast(`✅ 已將【${oldName}】改名為【${newName}】，所有資料皆已完整保留！`);
      } catch (err) {
        console.warn('Rename class error:', err);
        showToast('❌ 修改班級名稱時發生錯誤，請稍後再試');
      } finally {
        isClassDataReadyRef.current = true;
      }
    }, '輸入新班級名稱（例如：803班）');
  };

  const handleDeleteClass = (targetName) => {
    if (!isSuperAdmin) {
      showToast('🔒 僅系統管理員可刪除班級');
      return;
    }
    if (classes.length <= 1) {
      showToast('⚠️ 至少需保留一個班級');
      return;
    }
    openConfirm(`確定要刪除【${targetName}】嗎？\n刪除後將從選單與雲端移除，不會再自動出現。`, async () => {
      const next = classes.filter(c => c !== targetName);
      const nextDeleted = Array.from(new Set([...deletedClasses, targetName]));
      setClasses(next);
      setDeletedClasses(nextDeleted);
      if (currentClass === targetName && next.length > 0) {
        setCurrentClass(next[0]);
      }
      if (db) {
        await setDoc(getMetaRef(activeDbSource), { classes: next, deletedClasses: nextDeleted }, { merge: true }).catch(() => {});
        await deleteDoc(getClassDocRef(activeDbSource, targetName)).catch(() => {});
      }
      showToast(`🗑️ 已刪除班級【${targetName}】`);
    });
  };

  const handleResizeGrid = (rows, cols) => {
    const newTotal = rows * cols;
    setLayout(prev => ({
      gridRows: rows,
      gridCols: cols,
      blockedSeats: (prev.blockedSeats || []).filter(i => i < newTotal)
    }));
    setSeats(prev => {
      const next = Array(newTotal).fill(null);
      for (let i = 0; i < Math.min(prev.length, newTotal); i++) next[i] = prev[i];
      return next;
    });
    setLockedSeats(prev => prev.filter(i => i < newTotal));
    showToast(`✅ 座位網格已調整為 ${rows} × ${cols}`);
  };

  const toggleEnemyPair = (numA, numB) => {
    if (numA === numB) return;
    setEnemies(prev => {
      const next = { ...prev };
      const kA = String(numA), kB = String(numB);
      const listA = ensureArray(next[kA]);
      const listB = ensureArray(next[kB]);
      if (listA.includes(numB)) {
        next[kA] = listA.filter(n => n !== numB);
        next[kB] = listB.filter(n => n !== numA);
      } else {
        next[kA] = [...listA, numB];
        next[kB] = listB.includes(numA) ? listB : [...listB, numA];
      }
      return next;
    });
  };

  const handleSeatGridClick = (idx) => {
    const blocked = layout.blockedSeats || [];
    if (seatToolMode === 'block') {
      const isBlocked = blocked.includes(idx);
      const nextBlocked = isBlocked ? blocked.filter(i => i !== idx) : [...blocked, idx];
      setLayout(prev => ({ ...prev, blockedSeats: nextBlocked }));
      if (!isBlocked) {
        setLockedSeats(prev => prev.filter(i => i !== idx));
        setSeats(prev => prev.map((v, i) => i === idx ? null : v));
      }
      return;
    }
    if (seatToolMode === 'lock') {
      if (seats[idx] === null) { showToast('請先排入學生再鎖定釘子戶'); return; }
      setLockedSeats(prev => prev.includes(idx) ? prev.filter(i => i !== idx) : [...prev, idx]);
      return;
    }
    if (seatToolMode === 'enemy') {
      if (seats[idx] === null) return;
      if (selectedStudentNum === null) setSelectedStudentNum(seats[idx]);
      else if (selectedStudentNum === seats[idx]) setSelectedStudentNum(null);
      else toggleEnemyPair(selectedStudentNum, seats[idx]);
      return;
    }

    if (blocked.includes(idx)) { showToast('🚫 此格為限制走道'); return; }
    const next = [...seats];
    if (selectedStudentNum !== null) {
      if (lockedSeats.includes(idx)) { showToast('🔒 此座位已鎖定'); return; }
      const oldIdx = next.indexOf(selectedStudentNum);
      if (oldIdx !== -1 && !lockedSeats.includes(oldIdx)) next[oldIdx] = null;
      next[idx] = selectedStudentNum;
      setSeats(next);
      setSelectedStudentNum(null);
      setSelectedSeatIdx(null);
      return;
    }
    if (selectedSeatIdx === null) {
      if (next[idx] !== null) setSelectedSeatIdx(idx);
    } else if (selectedSeatIdx === idx) {
      setSelectedSeatIdx(null);
    } else {
      if (lockedSeats.includes(idx) || lockedSeats.includes(selectedSeatIdx)) {
        showToast('🔒 釘子戶座位無法互換');
        setSelectedSeatIdx(null);
        return;
      }
      [next[selectedSeatIdx], next[idx]] = [next[idx], next[selectedSeatIdx]];
      setSeats(next);
      setSelectedSeatIdx(null);
    }
  };

  const runSeatByNumber = () => {
    const next = [...seats];
    const lockedNums = lockedSeats.map(i => next[i]).filter(n => n !== null);
    const pool = sortedStudents.filter(s => !lockedNums.includes(s.number));
    let p = 0;
    for (let i = 0; i < next.length; i++) {
      if (!layout.blockedSeats?.includes(i) && !lockedSeats.includes(i)) {
        next[i] = pool[p] ? pool[p++].number : null;
      }
    }
    setSeats(next);
    showToast('✅ 已依座號順序排位');
  };

  const runBoyGirlSeats = () => {
    const next = [...seats];
    const lockedNums = lockedSeats.map(i => next[i]).filter(n => n !== null);
    const pool = sortedStudents.filter(s => !lockedNums.includes(s.number));
    const boys = pool.filter(s => s.gender === '男');
    const girls = pool.filter(s => s.gender === '女');
    let b = 0, g = 0, useBoy = true;
    for (let i = 0; i < next.length; i++) {
      if (layout.blockedSeats?.includes(i) || lockedSeats.includes(i)) continue;
      if (useBoy && b < boys.length) next[i] = boys[b++].number;
      else if (!useBoy && g < girls.length) next[i] = girls[g++].number;
      else if (b < boys.length) next[i] = boys[b++].number;
      else if (g < girls.length) next[i] = girls[g++].number;
      else next[i] = null;
      useBoy = !useBoy;
    }
    setSeats(next);
    showToast('✅ 已完成男女梅花座排位');
  };

  const runAIShuffle = () => {
    const next = [...seats];
    const lockedNums = lockedSeats.map(i => next[i]).filter(n => n !== null);
    const pool = sortedStudents.filter(s => !lockedNums.includes(s.number)).map(s => s.number);
    const openIndices = [];
    for (let i = 0; i < layout.gridRows * layout.gridCols; i++) {
      if (!layout.blockedSeats?.includes(i) && !lockedSeats.includes(i)) openIndices.push(i);
    }
    if (pool.length === 0) { showToast('⚠️ 沒有可排位的學生'); return; }
    pool.sort(() => Math.random() - 0.5);
    openIndices.forEach((seatIdx, i) => { next[seatIdx] = i < pool.length ? pool[i] : null; });

    const scoreConflicts = (arr) => {
      let score = 0;
      const pos = {};
      arr.forEach((n, i) => { if (n !== null) pos[n] = i; });
      Object.entries(enemies).forEach(([k, list]) => {
        const a = Number(k);
        if (pos[a] === undefined) return;
        const r1 = Math.floor(pos[a] / layout.gridCols), c1 = pos[a] % layout.gridCols;
        ensureArray(list).forEach(b => {
          if (pos[b] === undefined) return;
          const r2 = Math.floor(pos[b] / layout.gridCols), c2 = pos[b] % layout.gridCols;
          if (Math.abs(r1 - r2) <= 1 && Math.abs(c1 - c2) <= 1) score += 1;
        });
      });
      return score;
    };

    let cur = [...next], best = [...cur], bestScore = scoreConflicts(best);
    for (let t = 0; t < 3000 && bestScore > 0; t++) {
      if (openIndices.length < 2) break;
      const i1 = openIndices[Math.floor(Math.random() * openIndices.length)];
      const i2 = openIndices[Math.floor(Math.random() * openIndices.length)];
      if (i1 === i2) continue;
      const trial = [...cur];
      [trial[i1], trial[i2]] = [trial[i2], trial[i1]];
      const s = scoreConflicts(trial);
      if (s <= bestScore) { bestScore = s; best = [...trial]; cur = [...trial]; }
      else if (Math.random() > 0.96) cur = [...trial];
    }
    setSeats(best);
    showToast(bestScore === 0 ? '✨ AI 智慧大風吹完成！完美避開所有九宮格排斥！' : '⚠️ 排斥條件較多，已盡力最佳化排列。');
  };

  // 一人多職：彙整每位學生在幹部、小老師、掃地所有分區的擔任清單
  const studentAllRolesMap = useMemo(() => {
    const map = {};
    const ensure = (k) => {
      if (!map[k]) map[k] = { cadre: [], rep: [], sweep: [] };
      return map[k];
    };
    roles.forEach(r => {
      const bucket = r.type === '幹部' ? 'cadre' : 'rep';
      ensureArray(r.assignees).forEach(n => ensure(String(n))[bucket].push(r.name));
    });
    sweeps.forEach(r => {
      ensureArray(r.assignees).forEach(n => ensure(String(n)).sweep.push(r.name));
    });
    return map;
  }, [roles, sweeps]);

  const currentTabAssignedCountMap = useMemo(() => {
    const list = roleSubTab === 'cadre' ? roles.filter(r => r.type === '幹部')
      : roleSubTab === 'rep' ? roles.filter(r => r.type === '小老師')
      : sweeps;
    const map = {};
    list.forEach(r => {
      ensureArray(r.assignees).forEach(n => {
        const k = String(n);
        map[k] = (map[k] || 0) + 1;
      });
    });
    return map;
  }, [roleSubTab, roles, sweeps]);

  const currentTabAssignedSet = useMemo(
    () => new Set(Object.keys(currentTabAssignedCountMap)),
    [currentTabAssignedCountMap]
  );

  const handleAssignToRole = (isSweep, roleId) => {
    if (selectedRoleStudent === null) { showToast('👆 請先點選上方任一位學生'); return; }
    const targetList = isSweep ? sweeps : roles;
    const targetRole = targetList.find(r => r.id === roleId);
    if (!targetRole) return;

    const alreadyIn = ensureArray(targetRole.assignees).some(n => String(n) === String(selectedRoleStudent));
    const stuObj = students.find(s => String(s.number) === String(selectedRoleStudent));
    const stuLabel = stuObj ? `${stuObj.number}號 ${stuObj.name}` : `${selectedRoleStudent}號`;

    if (alreadyIn) {
      showToast(`ℹ️ ${stuLabel} 已經擔任「${targetRole.name}」囉（要移除請按名字旁的 ×）`);
      return;
    }

    const updater = (list) => list.map(r => {
      if (r.id !== roleId) return r;
      const cur = ensureArray(r.assignees);
      if (cur.some(n => String(n) === String(selectedRoleStudent))) return r;
      return { ...r, assignees: [...cur, selectedRoleStudent] };
    });
    if (isSweep) setSweeps(updater);
    else setRoles(updater);

    showToast(`✅ 已指派 ${stuLabel} 擔任「${targetRole.name}」`);
    if (!keepRoleStudentSelected) setSelectedRoleStudent(null);
  };

  const handleRemoveFromRole = (e, isSweep, roleId, stuNum) => {
    e.stopPropagation();
    const updater = (list) => list.map(r => r.id === roleId ? { ...r, assignees: ensureArray(r.assignees).filter(n => String(n) !== String(stuNum)) } : r);
    if (isSweep) setSweeps(updater);
    else setRoles(updater);
  };

  const handleAddRoleItem = (category) => {
    openPrompt(`新增${category}名稱：`, '', (val) => {
      const name = val.trim();
      if (!name) return;
      const item = { id: String(Date.now()), type: category, name, assignees: [] };
      if (category === '內掃' || category === '外掃') setSweeps(prev => [...prev, item]);
      else setRoles(prev => [...prev, item]);
      showToast(`✅ 已新增「${name}」`);
    }, `輸入${category}名稱`);
  };

  const currentMonth = new Date().getMonth() + 1;
  const isBirthdayThisMonth = (b) => {
    if (!b) return false;
    const parts = String(b).split(/[\/\-]/);
    if (parts.length >= 2) {
      const m = parts.length === 3 ? Number(parts[1]) : Number(parts[0]);
      return m === currentMonth;
    }
    return false;
  };

  const handleSaveStudent = (e) => {
    e.preventDefault();
    if (!studentModal) return;
    const num = Number(studentModal.number);
    const name = studentModal.name.trim();
    if (!num || !name) { showToast('❌ 座號與姓名為必填'); return; }
    const stuObj = {
      id: studentModal.isNew ? `st-${Date.now()}-${num}` : studentModal.id,
      number: num,
      name,
      gender: studentModal.gender || '女',
      birthday: studentModal.birthday || '',
      studentPhone: studentModal.studentPhone || '',
      parentPhone: studentModal.parentPhone || '',
      parentLineId: studentModal.parentLineId || '',
      address: studentModal.address || '',
      note: studentModal.note || ''
    };
    if (studentModal.isNew) {
      if (students.some(s => Number(s.number) === num)) {
        showToast(`❌ 座號 ${num} 號已存在`);
        return;
      }
      setStudents(prev => [...prev, stuObj]);
      showToast(`✅ 已新增 ${num}號 ${name}`);
    } else {
      setStudents(prev => prev.map(s => s.id === stuObj.id ? stuObj : s));
      showToast(`✅ 已更新 ${num}號 ${name}`);
    }
    setStudentModal(null);
  };

  const handleBatchImport = () => {
    const lines = batchText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    if (lines.length === 0) { showToast('⚠️ 請先貼上資料'); return; }
    const imported = [];
    lines.forEach((line, idx) => {
      const cols = line.split(/\t|,/).map(c => c.trim());
      const num = Number(cols[0]);
      const name = cols[1];
      if (!num || !name) return;
      imported.push({
        id: `imp-${Date.now()}-${idx}-${num}`,
        number: num,
        name,
        gender: cols[2] === '男' || cols[2] === '女' ? cols[2] : (num <= 20 ? '女' : '男'),
        birthday: cols[3] || '',
        studentPhone: cols[4] || '',
        parentPhone: cols[5] || '',
        address: cols[6] || '',
        note: cols[7] || ''
      });
    });
    if (imported.length === 0) { showToast('❌ 無法解析任何有效名單'); return; }
    setStudents(prev => {
      const map = new Map(prev.map(s => [Number(s.number), s]));
      imported.forEach(s => map.set(Number(s.number), s));
      return Array.from(map.values());
    });
    setBatchText('');
    setShowBatchImport(false);
    showToast(`✅ 成功匯入 ${imported.length} 位學生`);
  };

  const handleSaveCounsel = (e) => {
    e.preventDefault();
    const targetStuNum = counselForm.studentNum !== null && counselForm.studentNum !== undefined
      ? Number(counselForm.studentNum)
      : counselStudent;
    if (targetStuNum === null || targetStuNum === undefined || !counselForm.content.trim()) {
      showToast('❌ 請選擇所屬學生並輸入輔導內容');
      return;
    }
    if (editingCounselId) {
      setCounselingRecords(prev => prev.map(r => r.id === editingCounselId ? {
        ...r,
        studentNum: targetStuNum,
        date: counselForm.date,
        type: counselForm.type,
        content: counselForm.content.trim(),
        action: counselForm.action.trim(),
        related: counselForm.related
      } : r));
      setEditingCounselId(null);
      showToast('✅ 已更新輔導紀錄');
    } else {
      const newRec = {
        id: String(Date.now()),
        studentNum: targetStuNum,
        date: counselForm.date,
        type: counselForm.type,
        content: counselForm.content.trim(),
        action: counselForm.action.trim(),
        related: counselForm.related
      };
      setCounselingRecords(prev => [newRec, ...prev]);
      showToast('✅ 已新增輔導紀錄');
    }
    setCounselForm({ date: getTodayStr(), type: '日常', content: '', action: '', related: [], studentNum: null });
  };

  const handleQuickAssignCounsel = (recId, newStuNum) => {
    const n = Number(newStuNum);
    if (!n) return;
    setCounselingRecords(prev => prev.map(r => r.id === recId ? { ...r, studentNum: n } : r));
    showToast(`✅ 已歸類至 ${n} 號學生`);
  };

  const handleExportCounselCSV = (onlyBForm = false) => {
    const list = onlyBForm ? counselingRecords.filter(r => r.type === 'B表') : counselingRecords;
    const rows = list.map(r => {
      const stu = students.find(s => String(s.number) === String(r.studentNum));
      const relStr = ensureArray(r.related).map(n => {
        const rs = students.find(s => String(s.number) === String(n));
        return rs ? `${rs.number}號${rs.name}` : `${n}號`;
      }).join('、');
      return [
        r.date,
        stu ? `${stu.number}號 ${stu.name}` : `未歸類(${r.studentNum ?? ''})`,
        r.type,
        r.content,
        r.action || '',
        relStr
      ];
    });
    downloadCSV(`${currentClass}_${onlyBForm ? 'B表輔導紀錄' : '全部輔導紀錄'}_${getTodayStr()}.csv`, ['日期', '學生', '類型', '輔導內容', '後續處理', '關聯學生'], rows);
    showToast(`📥 已匯出${onlyBForm ? ' B表' : '全部'}輔導紀錄 CSV`);
  };

  const allRolesAndSweeps = [...roles, ...sweeps];
  const mainHygiene = allRolesAndSweeps.find(r =>
    (r.name.includes('衛生股長') || r.name.includes('正衛生')) && !r.name.includes('副')
  );
  const viceHygiene = allRolesAndSweeps.find(r => r.name.includes('副衛生'));
  const formatLeader = (roleObj) => {
    const list = ensureArray(roleObj?.assignees);
    if (list.length === 0) return '尚未指派';
    return list.map(n => {
      const s = students.find(x => String(x.number) === String(n));
      return s ? `${s.number}號 ${s.name}` : `${n}號`;
    }).join('、');
  };

  return (
    <div className="morandi-theme min-h-screen w-full bg-[#F4F1EC] text-[#3F454A] pb-16">
      <style>{`
        html, body, #root {
          width: 100% !important;
          max-width: none !important;
          margin: 0 !important;
          padding: 0 !important;
          text-align: left !important;
          display: block !important;
        }

        .morandi-theme .bg-white { background-color: #FAF9F6; }
        .morandi-theme .bg-slate-50 { background-color: #F2EFEA; }
        .morandi-theme .bg-slate-100 { background-color: #E7E3DC; }
        .morandi-theme .bg-slate-800 { background-color: #6B737B; }
        .morandi-theme .bg-slate-900 { background-color: #535A61; }
        .morandi-theme .border-slate-200,
        .morandi-theme .border-slate-200\\/80 { border-color: #DBD2C9; }
        .morandi-theme .border-slate-300 { border-color: #BEBEBE; }

        .morandi-theme .bg-indigo-600 { background-color: #7A848D; }
        .morandi-theme .hover\\:bg-indigo-700:hover { background-color: #67717A; }
        .morandi-theme .bg-indigo-50,
        .morandi-theme .bg-indigo-50\\/50,
        .morandi-theme .bg-indigo-50\\/70 { background-color: #ECEFF1; }
        .morandi-theme .bg-indigo-100 { background-color: #DFE4E8; }
        .morandi-theme .text-indigo-600,
        .morandi-theme .text-indigo-700,
        .morandi-theme .text-indigo-800,
        .morandi-theme .text-indigo-900 { color: #5B656E; }
        .morandi-theme .border-indigo-100,
        .morandi-theme .border-indigo-200 { border-color: #CCD2D6; }
        .morandi-theme .border-indigo-400,
        .morandi-theme .border-indigo-500,
        .morandi-theme .border-indigo-600 { border-color: #7A848D; }
        .morandi-theme .border-l-indigo-500 { border-left-color: #7A848D; }

        .morandi-theme .bg-sky-50,
        .morandi-theme .bg-sky-50\\/50 { background-color: #EDF0F2; }
        .morandi-theme .bg-sky-100 { background-color: #DFE4E8; }
        .morandi-theme .bg-sky-600 { background-color: #7A848D; }
        .morandi-theme .text-sky-700,
        .morandi-theme .text-sky-800 { color: #566069; }
        .morandi-theme .border-sky-200,
        .morandi-theme .border-sky-300,
        .morandi-theme .border-sky-400 { border-color: #999EA2; }

        .morandi-theme .bg-pink-50,
        .morandi-theme .bg-pink-50\\/50 { background-color: #F6EFEF; }
        .morandi-theme .bg-pink-100 { background-color: #ECDFDE; }
        .morandi-theme .text-pink-700,
        .morandi-theme .text-pink-800 { color: #875C5B; }
        .morandi-theme .border-pink-200,
        .morandi-theme .border-pink-300,
        .morandi-theme .border-pink-400 { border-color: #C09D9B; }

        .morandi-theme .bg-rose-50,
        .morandi-theme .bg-rose-50\\/50,
        .morandi-theme .bg-rose-50\\/70 { background-color: #F5ECEC; }
        .morandi-theme .bg-rose-100 { background-color: #EAD8D8; }
        .morandi-theme .bg-rose-500,
        .morandi-theme .bg-rose-600 { background-color: #976666; }
        .morandi-theme .text-rose-500,
        .morandi-theme .text-rose-600,
        .morandi-theme .text-rose-700,
        .morandi-theme .text-rose-800 { color: #8A5B5B; }
        .morandi-theme .border-rose-100,
        .morandi-theme .border-rose-200,
        .morandi-theme .border-rose-300 { border-color: #C09D9B; }
        .morandi-theme .border-rose-500,
        .morandi-theme .border-rose-600 { border-color: #976666; }

        .morandi-theme .bg-orange-50,
        .morandi-theme .bg-orange-50\\/90 { background-color: #F4ECEA; }
        .morandi-theme .bg-orange-500 { background-color: #976666; }
        .morandi-theme .hover\\:bg-orange-600:hover { background-color: #805454; }
        .morandi-theme .text-orange-600,
        .morandi-theme .text-orange-800 { color: #855858; }
        .morandi-theme .border-orange-200,
        .morandi-theme .border-orange-300 { border-color: #C09D9B; }

        .morandi-theme .bg-emerald-50,
        .morandi-theme .bg-emerald-50\\/60,
        .morandi-theme .bg-emerald-50\\/70,
        .morandi-theme .bg-teal-50 { background-color: #EEF2EE; }
        .morandi-theme .bg-emerald-100 { background-color: #DCE3DC; }
        .morandi-theme .bg-emerald-500,
        .morandi-theme .bg-emerald-600 { background-color: #7E9280; }
        .morandi-theme .hover\\:bg-emerald-600:hover { background-color: #6B7E6D; }
        .morandi-theme .bg-teal-600 { background-color: #7A8B84; }
        .morandi-theme .text-emerald-600,
        .morandi-theme .text-emerald-700,
        .morandi-theme .text-emerald-800,
        .morandi-theme .text-emerald-900,
        .morandi-theme .text-teal-800,
        .morandi-theme .text-teal-900 { color: #4F6151; }
        .morandi-theme .border-emerald-100,
        .morandi-theme .border-emerald-200,
        .morandi-theme .border-teal-200 { border-color: #CCD2CC; }
        .morandi-theme .border-emerald-500,
        .morandi-theme .border-teal-500 { border-color: #A9B7AA; }

        .morandi-theme .bg-amber-50,
        .morandi-theme .bg-amber-50\\/30 { background-color: #F4EFE8; }
        .morandi-theme .bg-amber-100 { background-color: #E7DFD5; }
        .morandi-theme .bg-amber-500 { background-color: #A8947E; }
        .morandi-theme .text-amber-600,
        .morandi-theme .text-amber-700,
        .morandi-theme .text-amber-800,
        .morandi-theme .text-amber-900 { color: #6B5C4D; }
        .morandi-theme .border-amber-200,
        .morandi-theme .border-amber-300,
        .morandi-theme .border-amber-400 { border-color: #C7B9A9; }

        .morandi-theme .bg-violet-50,
        .morandi-theme .bg-purple-50 { background-color: #EFEFF2; }
        .morandi-theme .bg-purple-600 { background-color: #93939B; }
        .morandi-theme .text-violet-600,
        .morandi-theme .text-purple-700,
        .morandi-theme .text-purple-800 { color: #666670; }
        .morandi-theme .border-purple-200,
        .morandi-theme .border-purple-600 { border-color: #93939B; }

        .morandi-theme .from-indigo-600.to-sky-600,
        .morandi-theme .from-indigo-600.to-sky-500 {
          background-image: linear-gradient(to right, #7A848D, #93939B);
        }

        @media print {
          @page { size: A4 ${printMode === 'seating' ? 'landscape' : 'portrait'}; margin: 8mm; }
          body { background: #fff !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          .morandi-theme .print-page { background-color: #fff !important; }
          .no-print { display: none !important; }
          .print-page { box-shadow: none !important; border: none !important; margin: 0 !important; padding: 0 !important; max-width: 100% !important; width: 100% !important; }
          .print-avoid-break { break-inside: avoid; page-break-inside: avoid; }
        }
      `}</style>

      {toastMsg && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[100] bg-slate-900 text-white px-5 py-2.5 rounded-2xl shadow-2xl font-bold text-sm no-print">
          {toastMsg}
        </div>
      )}

      {confirmModal.isOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[95] flex items-center justify-center p-4 no-print">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <p className="text-sm font-bold text-slate-700 whitespace-pre-line pt-1">{confirmModal.msg}</p>
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setConfirmModal({ isOpen: false, msg: '', onConfirm: null })} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-600 font-bold text-sm">取消</button>
              <button onClick={() => { const fn = confirmModal.onConfirm; setConfirmModal({ isOpen: false, msg: '', onConfirm: null }); if (fn) fn(); }} className="px-5 py-2 rounded-xl bg-indigo-600 text-white font-black text-sm">確定</button>
            </div>
          </div>
        </div>
      )}

      {promptModal.isOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[95] flex items-center justify-center p-4 no-print">
          <form onSubmit={(e) => { e.preventDefault(); const fn = promptModal.onConfirm; const val = promptModal.value; setPromptModal({ isOpen: false, title: '', value: '', placeholder: '', onConfirm: null }); if (fn) fn(val); }} className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl space-y-4">
            <h3 className="text-base font-black text-slate-800">{promptModal.title}</h3>
            <input type="text" autoFocus value={promptModal.value} placeholder={promptModal.placeholder} onChange={e => setPromptModal(p => ({ ...p, value: e.target.value }))} className="w-full border-2 border-slate-200 rounded-xl p-2.5 text-sm font-bold outline-none focus:border-indigo-500" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPromptModal({ isOpen: false, title: '', value: '', placeholder: '', onConfirm: null })} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-600 font-bold text-sm">取消</button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-indigo-600 text-white font-black text-sm">確定</button>
            </div>
          </form>
        </div>
      )}

      {showLoginModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[90] flex items-center justify-center p-4 no-print">
          <form onSubmit={handleLoginSubmit} className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className={`w-10 h-10 rounded-2xl flex items-center justify-center ${loginRole === 'superAdmin' ? 'bg-amber-100 text-amber-800' : 'bg-indigo-50 text-indigo-600'}`}>
                  {loginRole === 'superAdmin' ? <Shield className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
                </div>
                <div>
                  <h3 className="text-lg font-black text-slate-800">
                    {loginRole === 'superAdmin' ? '系統管理員登入' : '導師後台登入'}
                  </h3>
                  <p className="text-[11px] font-bold text-slate-400">
                    {loginRole === 'superAdmin' ? '管理所有班級、重設各班密碼與跨班檢視' : '選擇班級並輸入該班導師密碼'}
                  </p>
                </div>
              </div>
              <button type="button" onClick={() => { setShowLoginModal(false); setLoginError(''); }} className="p-1 text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
            </div>

            <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-2xl">
              <button
                type="button"
                onClick={() => { setLoginRole('teacher'); setLoginError(''); setLoginPassword(''); }}
                className={`py-2 rounded-xl text-xs font-black transition ${loginRole === 'teacher' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
              >
                👩‍🏫 班級導師
              </button>
              <button
                type="button"
                onClick={() => { setLoginRole('superAdmin'); setLoginError(''); setLoginPassword(''); }}
                className={`py-2 rounded-xl text-xs font-black transition ${loginRole === 'superAdmin' ? 'bg-[#976666] text-white shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
              >
                👑 系統管理員
              </button>
            </div>

            <div className="space-y-3 text-sm">
              {loginRole === 'teacher' ? (
                <label className="block">
                  <span className="font-bold text-slate-600">選擇班級</span>
                  <select value={loginClass} onChange={e => setLoginClass(e.target.value)} className="mt-1 w-full border-2 border-slate-200 rounded-xl p-2.5 font-black text-indigo-700 bg-indigo-50/40 outline-none focus:border-indigo-500">
                    {classes.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </label>
              ) : (
                !superAdminPassword && (
                  <div className="text-[11px] font-black text-amber-800 bg-amber-50 border border-amber-200 p-2.5 rounded-xl">
                    💡 初次使用預設管理員密碼：<span className="font-mono text-xs">admin8888</span>（登入後可在班級管理中修改）
                  </div>
                )
              )}
              <label className="block">
                <span className="font-bold text-slate-600">{loginRole === 'superAdmin' ? '系統管理員密碼' : '登入密碼'}</span>
                <input
                  type="password"
                  autoFocus
                  required
                  value={loginPassword}
                  onChange={e => setLoginPassword(e.target.value)}
                  placeholder={loginRole === 'superAdmin' ? '請輸入系統管理員密碼' : '請輸入您的班級密碼'}
                  className="mt-1 w-full border-2 border-slate-200 rounded-xl p-2.5 font-bold outline-none focus:border-indigo-500"
                />
              </label>
              {loginError && <p className="text-xs font-bold text-rose-600 bg-rose-50 p-2.5 rounded-xl">{loginError}</p>}
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => { setShowLoginModal(false); setLoginError(''); }} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-600 font-bold text-sm">取消</button>
              <button type="submit" className={`px-5 py-2 rounded-xl text-white font-black text-sm ${loginRole === 'superAdmin' ? 'bg-[#976666] hover:bg-[#7F5252]' : 'bg-indigo-600 hover:bg-indigo-700'}`}>
                {loginRole === 'superAdmin' ? '登入管理員' : '登入後台'}
              </button>
            </div>
          </form>
        </div>
      )}

      {showChangeCredsModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[90] flex items-center justify-center p-4 no-print">
          <form onSubmit={handleSaveNewCreds} className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-slate-800 flex items-center gap-2"><KeyRound className="w-5 h-5 text-indigo-600" /> 修改【{currentClass}】密碼</h3>
              <button type="button" onClick={() => setShowChangeCredsModal(false)} className="p-1 text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
            </div>
            <div className="space-y-3 text-sm">
              <label className="block"><span className="font-bold text-slate-600">新密碼</span>
                <input type="password" autoFocus required value={newPasswordInput} onChange={e => setNewPasswordInput(e.target.value)} placeholder="輸入新密碼" className="mt-1 w-full border-2 border-slate-200 rounded-xl p-2.5 font-bold outline-none focus:border-indigo-500" />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setShowChangeCredsModal(false)} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-600 font-bold text-sm">取消</button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-indigo-600 text-white font-black text-sm">儲存變更</button>
            </div>
          </form>
        </div>
      )}

      {showClassManagerModal && isSuperAdmin && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[90] flex items-center justify-center p-4 no-print">
          <div className="bg-white rounded-3xl p-6 max-w-2xl w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-slate-800 flex items-center gap-2">
                <Settings className="w-5 h-5 text-[#976666]" /> 👑 系統管理員・班級清單設定（共 {classes.length} 班）
              </h3>
              <button onClick={() => setShowClassManagerModal(false)} className="p-1 text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
            </div>
            <div className="text-xs font-bold text-slate-600 bg-slate-50 p-3 rounded-2xl border border-slate-200 space-y-1">
              <div>💡 <strong>系統管理員專屬權限：</strong></div>
              <div>1. 新增班級後，可點「設密碼」為各班設定獨立導師密碼，再點「複製專屬連結」傳給該班老師。</div>
              <div>2. 一般班級導師登入後僅能操作自己的班務，無法看到此管理視窗或增刪其他班級。</div>
            </div>
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {classes.map(cls => (
                <div key={cls} className={`flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl border-2 ${currentClass === cls ? 'border-indigo-400 bg-indigo-50/50' : 'border-slate-200 bg-slate-50/60'}`}>
                  <div className="flex items-center gap-2">
                    <span className="font-black text-sm text-slate-800">{cls}</span>
                    {currentClass === cls && <span className="px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-black">目前檢視</span>}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      onClick={() => handleCopyClassLink(cls)}
                      title="複製此班級專屬網址"
                      className="px-2.5 py-1 rounded-lg bg-[#EEF2EE] border border-[#CCD2CC] text-xs font-black text-[#4F6151] hover:bg-[#7E9280] hover:text-white flex items-center gap-1 transition"
                    >
                      <Copy className="w-3 h-3" /> 複製連結
                    </button>
                    <button
                      onClick={() => handleSetClassPasswordByAdmin(cls)}
                      title="設定或重設此班級導師密碼"
                      className="px-2.5 py-1 rounded-lg bg-[#EDF1F4] border border-[#C5D0DA] text-xs font-black text-[#3F5364] hover:bg-[#5C7488] hover:text-white flex items-center gap-1 transition"
                    >
                      <KeyRound className="w-3 h-3" /> 導師密碼
                    </button>
                    <button
                      onClick={() => handleSetClassCounselingPasswordByAdmin(cls)}
                      title="設定此班級專屬的輔導紀錄二級密碼（各班獨立）"
                      className="px-2.5 py-1 rounded-lg bg-[#F5ECEC] border border-[#C09D9B] text-xs font-black text-[#835555] hover:bg-[#976666] hover:text-white flex items-center gap-1 transition"
                    >
                      <Shield className="w-3 h-3" /> 輔導密碼
                    </button>
                    <button
                      onClick={() => handleRenameClass(cls)}
                      title="修改班級名稱"
                      className="px-2.5 py-1 rounded-lg bg-[#F4EFE8] border border-[#C7B9A9] text-xs font-black text-[#6B5C4D] hover:bg-[#A8947E] hover:text-white flex items-center gap-1 transition"
                    >
                      <Edit3 className="w-3 h-3" /> 改名
                    </button>
                    {currentClass !== cls && (
                      <button onClick={() => { setCurrentClass(cls); setShowClassManagerModal(false); }} className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-xs font-black text-slate-700 hover:bg-indigo-50">切換</button>
                    )}
                    <button
                      onClick={() => handleDeleteClass(cls)}
                      disabled={classes.length <= 1}
                      title="刪除此班級"
                      className={`p-1.5 rounded-lg border transition ${classes.length <= 1 ? 'opacity-30 cursor-not-allowed border-slate-200 text-slate-400' : 'bg-rose-50 border-rose-200 text-rose-600 hover:bg-rose-500 hover:text-white'}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap justify-between items-center gap-2 pt-2 border-t border-slate-100">
              <div className="flex flex-wrap items-center gap-2">
                <button onClick={handleAddClass} className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs flex items-center gap-1">
                  <Plus className="w-4 h-4" /> 新增班級
                </button>
                <button onClick={handleSyncCloudClasses} className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 border border-slate-200 font-black text-xs flex items-center gap-1">
                  <RefreshCw className="w-3.5 h-3.5" /> 同步雲端班級
                </button>
                <button onClick={() => { setNewSuperPwdInput(''); setShowChangeSuperPwdModal(true); }} className="px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-black text-xs flex items-center gap-1">
                  <KeyRound className="w-3.5 h-3.5" /> 改管理員密碼
                </button>
              </div>
              <button onClick={() => setShowClassManagerModal(false)} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs">完成</button>
            </div>
          </div>
        </div>
      )}

      {showChangeSuperPwdModal && isSuperAdmin && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[92] flex items-center justify-center p-4 no-print">
          <form onSubmit={handleSaveSuperAdminPwd} className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-slate-800 flex items-center gap-1.5">
                <Shield className="w-4 h-4 text-[#976666]" /> 修改系統管理員密碼
              </h3>
              <button type="button" onClick={() => setShowChangeSuperPwdModal(false)} className="p-1 text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
            </div>
            <p className="text-xs font-bold text-slate-500">此密碼用於登入「👑 系統管理員」管理所有班級與重設各班密碼。</p>
            <input
              type="password"
              autoFocus
              required
              value={newSuperPwdInput}
              onChange={e => setNewSuperPwdInput(e.target.value)}
              placeholder="請輸入新的系統管理員密碼"
              className="w-full border-2 border-slate-200 rounded-xl p-2.5 font-bold outline-none focus:border-[#976666]"
            />
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setShowChangeSuperPwdModal(false)} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-600 font-bold text-sm">取消</button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-[#976666] hover:bg-[#7F5252] text-white font-black text-sm">儲存變更</button>
            </div>
          </form>
        </div>
      )}

      {showDbModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[90] flex items-center justify-center p-4 no-print">
          <div className="bg-white rounded-3xl p-6 max-w-lg w-full shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-slate-800 flex items-center gap-2"><Database className="w-5 h-5 text-indigo-600" /> 雲端資料庫診斷 (recordthings-a8ea0)</h3>
              <button onClick={() => setShowDbModal(false)} className="p-1 text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
            </div>
            <div className="text-xs font-bold text-slate-600 bg-slate-50 p-3 rounded-xl space-y-1">
              <div>目前使用路徑：<span className="text-indigo-700 font-black">{activeDbSource.label}</span></div>
              {rawDocSummary.metaKeys.length > 0 && (
                <div className="text-[11px] text-slate-500">meta 欄位：{rawDocSummary.metaKeys.join(', ')}</div>
              )}
              {rawDocSummary.classKeys.length > 0 && (
                <div className="text-[11px] text-slate-500">【{currentClass}】雲端欄位：{rawDocSummary.classKeys.join(' ｜ ')}</div>
              )}
            </div>
            <div className="space-y-2 max-h-56 overflow-y-auto">
              {dbScanResults.map((r, i) => {
                const isCurrent = r.mode === activeDbSource.mode && r.appId === activeDbSource.appId;
                return (
                  <div key={i} className={`p-3 rounded-2xl border-2 flex items-center justify-between gap-2 ${isCurrent ? 'border-indigo-500 bg-indigo-50/50' : 'border-slate-200'}`}>
                    <div className="min-w-0">
                      <div className="text-xs font-black text-slate-800 truncate">{r.label}</div>
                      {r.error ? (
                        <div className="text-[11px] font-bold text-rose-500 truncate">⚠️ {r.error}</div>
                      ) : (
                        <div className="text-[11px] font-bold text-slate-500">
                          找到 {r.classDocs.length} 個班級（{r.totalStudents} 位學生、{r.totalCounsel || 0} 筆輔導）
                          {r.classDocs.length > 0 && `：${r.classDocs.map(c => `${c.name}(${c.stuCount}人/${c.counselCount || 0}輔導)`).join('、')}`}
                        </div>
                      )}
                    </div>
                    <button onClick={() => {
                      setActiveDbSource({ label: r.label, mode: r.mode, appId: r.appId });
                      if (r.classDocs.length > 0) {
                        const names = r.classDocs.map(c => c.name);
                        setClasses(prev => Array.from(new Set([...names, ...prev])));
                        setCurrentClass(names[0]);
                      }
                      setShowDbModal(false);
                      showToast(`✅ 已切換至 ${r.label}`);
                    }} className={`px-3 py-1.5 rounded-xl text-xs font-black shrink-0 ${isCurrent ? 'bg-indigo-600 text-white' : 'bg-slate-100 hover:bg-indigo-100 text-slate-700'}`}>
                      {isCurrent ? '使用中' : '切換'}
                    </button>
                  </div>
                );
              })}
            </div>
            <div className="flex gap-2 pt-2 border-t border-slate-100">
              <input type="text" value={customAppIdInput} onChange={e => setCustomAppIdInput(e.target.value)} placeholder="手動輸入 Firebase artifacts 資料夾名稱..." className="flex-1 border-2 border-slate-200 rounded-xl px-3 py-2 text-xs font-bold outline-none focus:border-indigo-500" />
              <button onClick={() => {
                const v = customAppIdInput.trim();
                if (!v) return;
                setActiveDbSource({ label: `artifacts/${v}`, mode: 'artifacts', appId: v });
                setCustomAppIdInput('');
                setShowDbModal(false);
                showToast(`✅ 已切換至 artifacts/${v}`);
              }} className="px-4 py-2 rounded-xl bg-indigo-600 text-white font-black text-xs">手動連線</button>
            </div>
            <div className="flex justify-between items-center pt-1">
              <button onClick={scanCloudSources} className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center gap-1">
                <RefreshCw className={`w-3.5 h-3.5 ${isScanningDb ? 'animate-spin' : ''}`} /> 重新掃描雲端
              </button>
              <button onClick={() => setShowDbModal(false)} className="px-4 py-2 rounded-xl bg-slate-800 text-white font-bold text-xs">關閉</button>
            </div>
          </div>
        </div>
      )}

      {/* 頂部導覽列 */}
      <header className="bg-[#FAF8F5]/95 backdrop-blur border-b border-[#DBD2C9] sticky top-0 z-40 no-print shadow-sm w-full">
        <div className="w-full px-3 sm:px-6 min-h-[4rem] py-2 flex flex-wrap lg:flex-nowrap items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2.5 shrink-0 order-1">
            <div className="w-9 h-9 bg-gradient-to-br from-[#7A848D] to-[#93939B] rounded-xl flex items-center justify-center shadow-sm">
              <Briefcase className="w-5 h-5 text-white" />
            </div>
            <span className="font-black text-base text-[#4A5056] hidden xl:block">導師班務系統</span>
            <div className="flex items-center gap-1 bg-[#EFECE6] border border-[#DBD2C9] rounded-xl px-2 py-1">
              <select value={currentClass} onChange={e => handleClassSelectChange(e.target.value)} className="bg-transparent font-black text-[#5B656E] text-sm outline-none cursor-pointer">
                {classes.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
              <button onClick={() => handleCopyClassLink(currentClass)} title="複製本班專屬網址（分享給該班老師或加入書籤）" className="p-1 rounded-lg bg-[#FAF9F6] border border-[#DBD2C9] text-[#5B656E] hover:bg-[#7A848D] hover:text-white transition">
                <Copy className="w-3.5 h-3.5" />
              </button>
              {isSuperAdmin && (
                <>
                  <button onClick={handleAddClass} title="新增班級（系統管理員）" className="p-1 rounded-lg bg-[#976666] text-white hover:bg-[#7F5252] transition">
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                  <button onClick={() => setShowClassManagerModal(true)} title="管理／設定班級（系統管理員）" className="p-1 rounded-lg bg-[#FAF9F6] border border-[#C09D9B] text-[#976666] hover:bg-[#976666] hover:text-white transition">
                    <Settings className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </div>
          </div>

          <nav className="order-3 lg:order-2 w-full lg:w-auto flex flex-wrap items-center justify-center lg:justify-start gap-1 pt-1 lg:pt-0 border-t lg:border-t-0 border-[#EAE4DC]">
            {[
              { id: 'attendance', icon: Clock, label: '早自習點名', public: true },
              { id: 'collection', icon: CheckSquare, label: '作業與收件', public: true },
              { id: 'exam', icon: FileText, label: '段考大屏', public: true },
              { id: 'attendanceReport', icon: BarChart3, label: '出缺勤統計', public: false },
              { id: 'seating', icon: Grid, label: '座位安排', public: false },
              { id: 'roles', icon: Briefcase, label: '職務與掃地', public: false },
              { id: 'students', icon: Users, label: '學生通訊錄', public: false },
              { id: 'counseling', icon: ClipboardList, label: '輔導紀錄', public: false },
              { id: 'print', icon: Printer, label: '列印中心', public: false }
            ].filter(t => t.public || isAdmin).map(tab => {
              const TabIcon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => {
                    if (tab.id !== 'counseling') setIsCounselingUnlocked(false);
                    setActiveTab(tab.id);
                  }}
                  className={`px-2.5 py-1.5 rounded-xl font-bold text-xs sm:text-sm flex items-center gap-1 whitespace-nowrap shrink-0 transition ${
                    activeTab === tab.id ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-600 hover:bg-slate-100 hover:text-indigo-600'
                  }`}
                >
                  <TabIcon className="w-4 h-4 shrink-0" /> {tab.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0 order-2 lg:order-3">
            <button
              onClick={() => setShowDbModal(true)}
              title="查看與切換雲端舊資料路徑"
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-indigo-50 border border-slate-200 text-xs font-bold text-slate-600 transition"
            >
              <span className={`w-2 h-2 rounded-full ${isScanningDb || saveStatus === 'saving' ? 'bg-amber-400 animate-pulse' : dbStatus === 'connected' ? 'bg-emerald-500' : 'bg-rose-400'}`}></span>
              {isScanningDb ? '掃描舊資料...' : saveStatus === 'saving' ? '儲存中...' : dbStatus === 'connected' ? '雲端已連線' : '本機模式'}
            </button>

            {!isAdmin ? (
              <button
                onClick={() => { setLoginRole('teacher'); setLoginClass(currentClass); setLoginError(''); setShowLoginModal(true); }}
                className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs sm:text-sm flex items-center gap-1.5 shadow-md transition"
              >
                <Lock className="w-4 h-4" /> 導師 / 管理員登入
              </button>
            ) : (
              <div className="flex items-center gap-1.5">
                {isSuperAdmin && (
                  <button
                    onClick={() => setShowClassManagerModal(true)}
                    title="開啟系統管理員班級管理"
                    className="px-2.5 py-2 rounded-xl bg-[#976666] hover:bg-[#7F5252] text-white font-black text-xs flex items-center gap-1 shadow-sm transition"
                  >
                    👑 班級管理
                  </button>
                )}
                <button
                  onClick={() => { setNewPasswordInput(''); setShowChangeCredsModal(true); }}
                  title="修改目前班級導師密碼"
                  className="p-2 rounded-xl bg-slate-100 hover:bg-indigo-100 text-slate-600 hover:text-indigo-700 transition"
                >
                  <KeyRound className="w-4 h-4" />
                </button>
                <button
                  onClick={handleLogoutAdmin}
                  className="px-3 py-2 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 font-black text-xs flex items-center gap-1.5 transition"
                >
                  <Unlock className="w-3.5 h-3.5" /> 鎖定回早自習
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="w-full px-4 sm:px-6 py-5">
        {/* ================= 1. 早自習點名（純點名） ================= */}
        {activeTab === 'attendance' && (
          <AttendanceBoard
            key="attendance"
            boardScope="attendance"
            students={sortedStudents}
            seats={activeAttendanceSeating.seats}
            blockedSeats={activeAttendanceSeating.blockedSeats}
            gridCols={activeAttendanceSeating.gridCols}
            seatingSourceLabel={activeAttendanceSeating.label}
            attendanceData={attendanceData}
            onUpdateAttendance={setAttendanceData}
            classTitle={currentClass}
            showToast={showToast}
            openConfirm={openConfirm}
            verifyPassword={verifyCurrentPassword}
            isAdmin={isAdmin}
            lineConfig={lineConfig}
            onUpdateLineConfig={setLineConfig}
          />
        )}

        {/* ================= 1A. 作業與收件（免登入檢視、解鎖後點收與 LINE 催交） ================= */}
        {activeTab === 'collection' && (
          <AttendanceBoard
            key="collection"
            boardScope="collection"
            students={sortedStudents}
            seats={activeAttendanceSeating.seats}
            blockedSeats={activeAttendanceSeating.blockedSeats}
            gridCols={activeAttendanceSeating.gridCols}
            seatingSourceLabel={activeAttendanceSeating.label}
            attendanceData={attendanceData}
            onUpdateAttendance={setAttendanceData}
            classTitle={currentClass}
            showToast={showToast}
            openConfirm={openConfirm}
            verifyPassword={verifyCurrentPassword}
            isAdmin={isAdmin}
            lineConfig={lineConfig}
            onUpdateLineConfig={setLineConfig}
          />
        )}

        {/* ================= 1C. 段考大屏（免登入公開檢視） ================= */}
        {activeTab === 'exam' && (
          <ExamBoard
            students={sortedStudents}
            attendanceData={attendanceData}
            examSchedule={examSchedule}
            onUpdateExamSchedule={setExamSchedule}
            classTitle={currentClass}
            isAdmin={isAdmin}
            onGoToAttendance={() => setActiveTab('attendance')}
            showToast={showToast}
            openConfirm={openConfirm}
          />
        )}

        {/* ================= 1B. 後台出缺勤統計整理 ================= */}
        {activeTab === 'attendanceReport' && isAdmin && (
          <AttendanceAdminReport
            students={sortedStudents}
            attendanceData={attendanceData}
            onUpdateAttendance={setAttendanceData}
            classTitle={currentClass}
            showToast={showToast}
            openConfirm={openConfirm}
          />
        )}

        {/* ================= 2. 座位安排 ================= */}
        {activeTab === 'seating' && (
          <div className="flex flex-col lg:flex-row gap-6">
            <div className="w-full lg:w-72 bg-white rounded-3xl shadow-sm border border-slate-200/80 p-5 flex flex-col gap-4 shrink-0">
              <h3 className="font-black text-base text-slate-800 flex items-center gap-2"><Grid className="w-5 h-5 text-indigo-500" /> 班級名單分流</h3>
              <div className="space-y-4 max-h-[420px] overflow-y-auto pr-1">
                <div>
                  <h4 className="text-xs font-black text-rose-500 mb-2">🔴 尚未入座 ({sortedStudents.filter(s => !seats.includes(s.number)).length})</h4>
                  <div className="grid grid-cols-2 gap-1.5">
                    {sortedStudents.filter(s => !seats.includes(s.number)).map(s => {
                      const isSel = selectedStudentNum === s.number;
                      const isAvoid = seatToolMode === 'enemy' && selectedStudentNum !== null && ensureArray(enemies[String(selectedStudentNum)]).includes(s.number);
                      return (
                        <button key={s.id} onClick={() => {
                          if (seatToolMode === 'enemy') {
                            if (selectedStudentNum === null) setSelectedStudentNum(s.number);
                            else if (selectedStudentNum === s.number) setSelectedStudentNum(null);
                            else toggleEnemyPair(selectedStudentNum, s.number);
                          } else {
                            setSeatToolMode('assign');
                            setSelectedStudentNum(isSel ? null : s.number);
                            setSelectedSeatIdx(null);
                          }
                        }} className={`p-2 rounded-xl text-xs font-black border-2 text-left truncate transition ${
                          seatToolMode === 'enemy' && isSel ? 'bg-indigo-600 text-white border-indigo-600' :
                          isAvoid ? 'bg-rose-500 text-white border-rose-500' :
                          isSel ? 'bg-indigo-600 text-white border-indigo-600' :
                          'bg-rose-50/50 border-rose-200 text-rose-800 hover:border-rose-400'
                        }`}>
                          {s.number} {s.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div>
                  <h4 className="text-xs font-black text-emerald-600 mb-2">🟢 已在座位上 ({sortedStudents.filter(s => seats.includes(s.number)).length})</h4>
                  <div className="grid grid-cols-2 gap-1.5">
                    {sortedStudents.filter(s => seats.includes(s.number)).map(s => {
                      const isSel = seatToolMode === 'enemy' && selectedStudentNum === s.number;
                      const isAvoid = seatToolMode === 'enemy' && selectedStudentNum !== null && ensureArray(enemies[String(selectedStudentNum)]).includes(s.number);
                      return (
                        <button key={s.id} onClick={() => {
                          if (seatToolMode === 'enemy') {
                            if (selectedStudentNum === null) setSelectedStudentNum(s.number);
                            else if (selectedStudentNum === s.number) setSelectedStudentNum(null);
                            else toggleEnemyPair(selectedStudentNum, s.number);
                          } else {
                            setSelectedSeatIdx(seats.indexOf(s.number));
                            setSelectedStudentNum(null);
                          }
                        }} className={`p-2 rounded-xl text-xs font-black border-2 text-left truncate transition ${
                          isSel ? 'bg-indigo-600 text-white border-indigo-600' :
                          isAvoid ? 'bg-rose-500 text-white border-rose-500' :
                          'bg-emerald-50/60 border-emerald-200 text-emerald-800 hover:border-emerald-400'
                        }`}>
                          {s.number} {s.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <button onClick={runSeatByNumber} className="py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-black text-xs">依座號排位</button>
                  <button onClick={runBoyGirlSeats} className="py-2 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 font-black text-xs">男女梅花座</button>
                </div>
                <button onClick={runAIShuffle} className="w-full py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-sky-600 hover:from-indigo-700 hover:to-sky-700 text-white font-black text-sm flex items-center justify-center gap-1.5 shadow-md">
                  <RefreshCw className="w-4 h-4" /> AI 智慧大風吹
                </button>
              </div>
            </div>

            <div className="flex-1 space-y-5 min-w-0">
              <div className="bg-white rounded-3xl shadow-sm border border-slate-200/80 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <div className="flex flex-wrap gap-2">
                    <button onClick={() => { setSeatToolMode('assign'); setSelectedStudentNum(null); }} className={`px-3 py-1.5 rounded-xl text-xs font-black border ${seatToolMode === 'assign' ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-slate-50 text-slate-600 border-slate-200'}`}>👆 一般排座</button>
                    <button onClick={() => { setSeatToolMode(m => m === 'block' ? 'assign' : 'block'); setSelectedStudentNum(null); }} className={`px-3 py-1.5 rounded-xl text-xs font-black border ${seatToolMode === 'block' ? 'bg-rose-600 text-white border-rose-600' : 'bg-rose-50 text-rose-600 border-rose-200'}`}>🚫 限制座位/走道</button>
                    <button onClick={() => { setSeatToolMode(m => m === 'lock' ? 'assign' : 'lock'); setSelectedStudentNum(null); }} className={`px-3 py-1.5 rounded-xl text-xs font-black border ${seatToolMode === 'lock' ? 'bg-amber-500 text-white border-amber-500' : 'bg-amber-50 text-amber-700 border-amber-200'}`}>🔒 釘子戶鎖定</button>
                    <button onClick={() => { setSeatToolMode(m => m === 'enemy' ? 'assign' : 'enemy'); setSelectedStudentNum(null); }} className={`px-3 py-1.5 rounded-xl text-xs font-black border ${seatToolMode === 'enemy' ? 'bg-purple-600 text-white border-purple-600' : 'bg-purple-50 text-purple-700 border-purple-200'}`}>⚡ 九宮格排斥設定</button>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => openPrompt('儲存歷史座位表名稱：', `${new Date().toLocaleDateString('zh-TW')} 座位表`, (name) => {
                      if (!name.trim()) return;
                      setSavedSeatLayouts(prev => [{ id: String(Date.now()), name: name.trim(), seats: [...seats], layout: { ...layout } }, ...prev]);
                      showToast('✅ 已封存座位表');
                    })} className="px-3 py-1.5 rounded-xl bg-indigo-600 text-white font-black text-xs flex items-center gap-1"><Save className="w-3.5 h-3.5" /> 儲存快照</button>
                    <button onClick={() => openConfirm('確定清空所有座位嗎？', () => { setSeats(Array(layout.gridRows * layout.gridCols).fill(null)); setLockedSeats([]); })} className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-rose-50 text-slate-600 hover:text-rose-600 font-black text-xs">清空座位</button>
                  </div>
                </div>

                {seatToolMode === 'enemy' && (
                  <div className="mb-4 p-3 rounded-2xl bg-purple-50 border border-purple-200 text-xs font-bold text-purple-800">
                    ⚡ 排斥設定模式：先點選一位主角（變藍），再點選要避開九宮格的對象（變紅）。設定後按「AI 智慧大風吹」即自動避開。
                  </div>
                )}

                <div className="flex flex-col items-center overflow-x-auto pb-2">
                  <div className="bg-slate-800 text-white px-12 py-1.5 rounded-b-2xl font-black tracking-[0.4em] text-sm mb-5 border-t-4 border-sky-400">黑板 / 講台</div>
                  <div className="grid gap-2.5 w-full min-w-[540px]" style={{ gridTemplateColumns: `repeat(${layout.gridCols}, minmax(0, 1fr))` }}>
                    {Array.from({ length: layout.gridRows * layout.gridCols }).map((_, idx) => {
                      const num = seats[idx];
                      const stu = num !== null ? students.find(s => Number(s.number) === Number(num)) : null;
                      const isBlocked = layout.blockedSeats?.includes(idx);
                      const isLocked = lockedSeats.includes(idx);
                      const isSel = selectedSeatIdx === idx;
                      const isEnemyMain = seatToolMode === 'enemy' && stu && selectedStudentNum === stu.number;
                      const isEnemyTarget = seatToolMode === 'enemy' && stu && selectedStudentNum !== null && ensureArray(enemies[String(selectedStudentNum)]).includes(stu.number);

                      return (
                        <div key={idx} onClick={() => handleSeatGridClick(idx)} className={`relative h-20 rounded-2xl border-2 flex flex-col items-center justify-center cursor-pointer transition select-none ${
                          isBlocked ? 'bg-slate-200/70 border-slate-300 text-slate-400' :
                          isEnemyMain ? 'bg-indigo-600 border-indigo-700 text-white scale-105' :
                          isEnemyTarget ? 'bg-rose-500 border-rose-600 text-white' :
                          isSel ? 'bg-indigo-50 border-indigo-500 ring-4 ring-indigo-500/20' :
                          stu ? (stu.gender === '男' ? 'bg-sky-50/50 border-sky-300' : 'bg-pink-50/50 border-pink-300') :
                          'bg-white border-dashed border-slate-300 hover:border-indigo-400'
                        } ${isLocked ? 'ring-2 ring-amber-400 border-amber-400' : ''}`}>
                          {isLocked && <span className="absolute -top-2 -right-2 w-5 h-5 bg-amber-100 border border-amber-300 rounded-full flex items-center justify-center text-[10px]">🔒</span>}
                          {isBlocked ? <span className="text-xs font-black">走道</span> : stu ? (
                            <>
                              <span className={`text-base font-black ${isEnemyMain || isEnemyTarget ? 'text-white' : stu.gender === '男' ? 'text-sky-700' : 'text-pink-700'}`}>{stu.number}</span>
                              <span className={`text-xs font-bold truncate max-w-full px-1 ${isEnemyMain || isEnemyTarget ? 'text-white/90' : 'text-slate-700'}`}>{stu.name}</span>
                            </>
                          ) : <span className="text-slate-300 text-xs font-bold">空位</span>}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap justify-center gap-2">
                  {[{ r: 5, c: 6 }, { r: 6, c: 5 }, { r: 6, c: 6 }, { r: 7, c: 5 }].map(o => (
                    <button key={`${o.r}x${o.c}`} onClick={() => handleResizeGrid(o.r, o.c)} className={`px-3 py-1.5 rounded-xl text-xs font-black border ${layout.gridRows === o.r && layout.gridCols === o.c ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-slate-50 text-slate-600 border-slate-200'}`}>
                      {o.r} × {o.c}
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-white p-5 rounded-3xl shadow-sm border border-slate-200/80">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <h4 className="font-black text-sm text-slate-700">📌 歷史座位表紀錄（可指定為早自習點名用座位）</h4>
                  {attendanceSeatLayoutId && (
                    <button onClick={() => { setAttendanceSeatLayoutId(null); showToast('✅ 早自習已改回自動抓「最新座位表」'); }} className="text-xs font-black text-indigo-600 bg-indigo-50 px-2.5 py-1 rounded-lg hover:bg-indigo-100">
                      改回使用最新座位表
                    </button>
                  )}
                </div>
                <div className="flex gap-3 overflow-x-auto pb-1">
                  {savedSeatLayouts.length === 0 && <span className="text-xs font-bold text-slate-400">尚無封存紀錄</span>}
                  {savedSeatLayouts.map(item => {
                    const isPinned = attendanceSeatLayoutId === item.id;
                    return (
                      <div key={item.id} className={`p-3 rounded-2xl min-w-[210px] flex flex-col gap-2 shrink-0 border-2 ${isPinned ? 'bg-indigo-50/70 border-indigo-400' : 'bg-slate-50 border-slate-200'}`}>
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-black text-xs text-slate-800 truncate">{item.name}</span>
                          {isPinned && <span className="text-[10px] font-black bg-indigo-600 text-white px-1.5 py-0.5 rounded-md shrink-0">點名中</span>}
                        </div>
                        <div className="flex gap-1.5">
                          <button onClick={() => {
                            setAttendanceSeatLayoutId(isPinned ? null : item.id);
                            showToast(isPinned ? '✅ 已取消指定，改回最新座位表' : `📌 已指定【${item.name}】為早自習點名座位表`);
                          }} className={`flex-1 text-xs font-black py-1 rounded-lg border flex items-center justify-center gap-1 ${isPinned ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white border-indigo-200 text-indigo-700 hover:bg-indigo-50'}`}>
                            <Pin className="w-3 h-3" /> {isPinned ? '已指定' : '設為點名用'}
                          </button>
                          <button onClick={() => openConfirm(`載入【${item.name}】？`, () => { setLayout(item.layout); setSeats(item.seats); setLockedSeats([]); showToast('✅ 已還原座位表'); })} className="px-2.5 bg-white border border-slate-300 text-xs font-black py-1 rounded-lg hover:bg-indigo-50">還原</button>
                          <button onClick={() => { if (isPinned) setAttendanceSeatLayoutId(null); setSavedSeatLayouts(prev => prev.filter(x => x.id !== item.id)); }} className="px-2 bg-rose-50 text-rose-500 rounded-lg border border-rose-200"><Trash2 className="w-3.5 h-3.5" /></button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================= 3. 職務與掃地（支援一人多職／連續指派） ================= */}
        {activeTab === 'roles' && (() => {
          const getRoleTooltip = (stuNum) => {
            const info = studentAllRolesMap[String(stuNum)];
            if (!info) return '目前尚未擔任任何職務或掃地工作';
            const parts = [];
            if (info.cadre.length > 0) parts.push(`幹部：${info.cadre.join('、')}`);
            if (info.rep.length > 0) parts.push(`小老師：${info.rep.join('、')}`);
            if (info.sweep.length > 0) parts.push(`掃地：${info.sweep.join('、')}`);
            return parts.length > 0 ? parts.join(' ｜ ') : '目前尚未擔任任何職務或掃地工作';
          };

          const getOtherTabsCount = (stuNum) => {
            const info = studentAllRolesMap[String(stuNum)];
            if (!info) return 0;
            const c = roleSubTab === 'cadre' ? 0 : info.cadre.length;
            const r = roleSubTab === 'rep' ? 0 : info.rep.length;
            const s = roleSubTab === 'sweep' ? 0 : info.sweep.length;
            return c + r + s;
          };

          const selStuObj = selectedRoleStudent !== null
            ? students.find(s => String(s.number) === String(selectedRoleStudent))
            : null;
          const selRoleInfo = selectedRoleStudent !== null ? studentAllRolesMap[String(selectedRoleStudent)] : null;
          const selAllNames = selRoleInfo
            ? [...selRoleInfo.cadre, ...selRoleInfo.rep, ...selRoleInfo.sweep]
            : [];

          return (
            <div className="space-y-4">
              <div className="bg-white p-4 rounded-3xl shadow-sm border border-slate-200/80 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                  <label className="inline-flex items-center gap-2 text-xs font-black text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={keepRoleStudentSelected}
                      onChange={e => setKeepRoleStudentSelected(e.target.checked)}
                      className="w-4 h-4 accent-[#5C7488]"
                    />
                    <span>✨ 連續指派模式（支援一人多職：選取學生後可連續點多個職位／掃區，切換分頁也保留選取）</span>
                  </label>

                  {selectedRoleStudent !== null && (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-3 py-1 rounded-xl bg-indigo-50 border border-indigo-200 text-xs font-black text-indigo-800">
                        目前選取：{selStuObj ? `${selStuObj.number}號 ${selStuObj.name}` : `${selectedRoleStudent}號`}
                        {selAllNames.length > 0 ? `（已兼 ${selAllNames.length} 項：${selAllNames.join('、')}）` : '（尚未擔任）'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedRoleStudent(null)}
                        className="px-3 py-1 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-black"
                      >
                        完成／取消選取
                      </button>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  <div className="bg-rose-50/70 p-3 rounded-2xl border border-rose-100">
                    <h4 className="font-black text-rose-600 text-xs mb-2">
                      🔴 本區尚未安排 ({sortedStudents.filter(s => !currentTabAssignedSet.has(String(s.number))).length} 人)
                    </h4>
                    <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                      {sortedStudents.filter(s => !currentTabAssignedSet.has(String(s.number))).map(s => {
                        const otherCnt = getOtherTabsCount(s.number);
                        return (
                          <button
                            key={s.id}
                            onClick={() => setSelectedRoleStudent(selectedRoleStudent === s.number ? null : s.number)}
                            title={getRoleTooltip(s.number)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-black border-2 transition inline-flex items-center gap-1 ${
                              selectedRoleStudent === s.number
                                ? 'bg-indigo-600 text-white border-indigo-600 scale-105'
                                : 'bg-white text-rose-700 border-rose-200 hover:border-rose-400'
                            }`}
                          >
                            <span>{s.number} {s.name}</span>
                            {otherCnt > 0 && (
                              <span className={`px-1 rounded text-[10px] leading-tight ${
                                selectedRoleStudent === s.number ? 'bg-white/25 text-white' : 'bg-amber-100 text-amber-800'
                              }`}>
                                他區{otherCnt}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="bg-emerald-50/70 p-3 rounded-2xl border border-emerald-100">
                    <h4 className="font-black text-emerald-700 text-xs mb-2">
                      🟢 本區已安排 ({sortedStudents.filter(s => currentTabAssignedSet.has(String(s.number))).length} 人) · 點擊可再加派其他職務
                    </h4>
                    <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                      {sortedStudents.filter(s => currentTabAssignedSet.has(String(s.number))).map(s => {
                        const tabCnt = currentTabAssignedCountMap[String(s.number)] || 1;
                        return (
                          <button
                            key={s.id}
                            onClick={() => setSelectedRoleStudent(selectedRoleStudent === s.number ? null : s.number)}
                            title={getRoleTooltip(s.number)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-black border-2 transition inline-flex items-center gap-1 ${
                              selectedRoleStudent === s.number
                                ? 'bg-indigo-600 text-white border-indigo-600 scale-105'
                                : 'bg-white text-emerald-700 border-emerald-200 hover:border-emerald-400'
                            }`}
                          >
                            <span>{s.number} {s.name}</span>
                            {tabCnt >= 2 && (
                              <span className={`px-1 rounded text-[10px] leading-tight ${
                                selectedRoleStudent === s.number ? 'bg-white/25 text-white' : 'bg-emerald-600 text-white'
                              }`}>
                                ×{tabCnt}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-3xl shadow-sm border border-slate-200/80 p-5">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                  <div className="inline-flex bg-slate-100 p-1 rounded-2xl">
                    <button onClick={() => setRoleSubTab('cadre')} className={`px-4 py-2 rounded-xl font-black text-sm ${roleSubTab === 'cadre' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500'}`}>班級幹部</button>
                    <button onClick={() => setRoleSubTab('rep')} className={`px-4 py-2 rounded-xl font-black text-sm ${roleSubTab === 'rep' ? 'bg-white text-amber-600 shadow-sm' : 'text-slate-500'}`}>各科小老師</button>
                    <button onClick={() => setRoleSubTab('sweep')} className={`px-4 py-2 rounded-xl font-black text-sm ${roleSubTab === 'sweep' ? 'bg-white text-emerald-600 shadow-sm' : 'text-slate-500'}`}>掃地工作</button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {roleSubTab === 'cadre' && <button onClick={() => handleAddRoleItem('幹部')} className="px-3.5 py-2 rounded-xl bg-indigo-600 text-white font-black text-xs">+ 新增幹部</button>}
                    {roleSubTab === 'rep' && <button onClick={() => handleAddRoleItem('小老師')} className="px-3.5 py-2 rounded-xl bg-amber-500 text-white font-black text-xs">+ 新增小老師</button>}
                    {roleSubTab === 'sweep' && (
                      <>
                        <button onClick={() => handleAddRoleItem('內掃')} className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white font-black text-xs">+ 新增內掃</button>
                        <button onClick={() => handleAddRoleItem('外掃')} className="px-3.5 py-2 rounded-xl bg-teal-600 text-white font-black text-xs">+ 新增外掃</button>
                      </>
                    )}
                    <button onClick={() => {
                      const rows = [
                        ...roles.map(r => [r.type, r.name, ensureArray(r.assignees).map(n => { const s = students.find(x => String(x.number) === String(n)); return s ? `${s.number}號${s.name}` : n; }).join('、')]),
                        ...sweeps.map(s => [`掃地(${s.type})`, s.name, ensureArray(s.assignees).map(n => { const st = students.find(x => String(x.number) === String(n)); return st ? `${st.number}號${st.name}` : n; }).join('、')])
                      ];
                      downloadCSV(`${currentClass}_職務與掃地.csv`, ['分類', '職位', '負責學生'], rows);
                      showToast('📥 已匯出職務表 CSV');
                    }} className="px-3.5 py-2 rounded-xl bg-slate-800 text-white font-black text-xs flex items-center gap-1"><Download className="w-3.5 h-3.5" /> 匯出 CSV</button>
                  </div>
                </div>

                {roleSubTab !== 'sweep' ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {roles.filter(r => r.type === (roleSubTab === 'cadre' ? '幹部' : '小老師')).map(role => {
                      const hasSelected = selectedRoleStudent !== null && ensureArray(role.assignees).some(n => String(n) === String(selectedRoleStudent));
                      return (
                        <div
                          key={role.id}
                          onClick={() => handleAssignToRole(false, role.id)}
                          className={`flex border-2 rounded-2xl overflow-hidden bg-white cursor-pointer transition ${
                            hasSelected
                              ? 'border-emerald-500 ring-2 ring-emerald-500/20'
                              : selectedRoleStudent !== null
                              ? 'border-indigo-300 hover:bg-indigo-50/40'
                              : 'border-slate-200'
                          }`}
                        >
                          <div className="w-[38%] bg-slate-50 p-3 flex items-center justify-between border-r border-slate-200 font-black text-sm text-slate-700">
                            <span className="truncate">{role.name}</span>
                            <button onClick={(e) => { e.stopPropagation(); openConfirm(`刪除「${role.name}」？`, () => setRoles(p => p.filter(x => x.id !== role.id))); }} className="text-slate-300 hover:text-rose-500"><Trash2 className="w-3.5 h-3.5" /></button>
                          </div>
                          <div className="flex-1 p-2.5 flex flex-wrap items-center gap-1.5 min-h-[54px]">
                            {ensureArray(role.assignees).map((n, i) => {
                              const s = students.find(x => String(x.number) === String(n));
                              return (
                                <span key={i} className="inline-flex items-center bg-indigo-50 border border-indigo-200 text-indigo-800 font-bold text-xs rounded-lg px-2 py-1 gap-1">
                                  {s ? `${s.number} ${s.name}` : n}
                                  <button onClick={(e) => handleRemoveFromRole(e, false, role.id, n)} className="text-indigo-400 hover:text-rose-600"><X className="w-3 h-3" /></button>
                                </span>
                              );
                            })}
                            {selectedRoleStudent !== null ? (
                              hasSelected ? (
                                <span className="text-[11px] font-black text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded-md">✓ 已擔任</span>
                              ) : (
                                <span className="text-[11px] font-black text-indigo-500">+ 點此加派</span>
                              )
                            ) : (
                              ensureArray(role.assignees).length === 0 && <span className="text-xs text-slate-300 font-bold">點此指派</span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {['內掃', '外掃'].map(area => (
                      <div key={area}>
                        <h4 className={`font-black text-sm px-3.5 py-2 rounded-xl mb-3 ${area === '內掃' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-teal-50 text-teal-800 border border-teal-200'}`}>{area}區域</h4>
                        <div className="space-y-2.5">
                          {sweeps.filter(s => s.type === area).map(role => {
                            const hasSelected = selectedRoleStudent !== null && ensureArray(role.assignees).some(n => String(n) === String(selectedRoleStudent));
                            return (
                              <div
                                key={role.id}
                                onClick={() => handleAssignToRole(true, role.id)}
                                className={`flex border-2 rounded-2xl overflow-hidden bg-white cursor-pointer transition ${
                                  hasSelected
                                    ? 'border-emerald-500 ring-2 ring-emerald-500/20'
                                    : selectedRoleStudent !== null
                                    ? 'border-emerald-300 hover:bg-emerald-50/30'
                                    : 'border-slate-200'
                                }`}
                              >
                                <div className="w-[38%] bg-slate-50 p-3 flex items-center justify-between border-r border-slate-200 font-black text-sm text-slate-700">
                                  <span className="truncate">{role.name}</span>
                                  <button onClick={(e) => { e.stopPropagation(); openConfirm(`刪除「${role.name}」？`, () => setSweeps(p => p.filter(x => x.id !== role.id))); }} className="text-slate-300 hover:text-rose-500"><Trash2 className="w-3.5 h-3.5" /></button>
                                </div>
                                <div className="flex-1 p-2.5 flex flex-wrap items-center gap-1.5 min-h-[54px]">
                                  {ensureArray(role.assignees).map((n, i) => {
                                    const s = students.find(x => String(x.number) === String(n));
                                    return (
                                      <span key={i} className="inline-flex items-center bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold text-xs rounded-lg px-2 py-1 gap-1">
                                        {s ? `${s.number} ${s.name}` : n}
                                        <button onClick={(e) => handleRemoveFromRole(e, true, role.id, n)} className="text-emerald-400 hover:text-rose-600"><X className="w-3 h-3" /></button>
                                      </span>
                                    );
                                  })}
                                  {selectedRoleStudent !== null ? (
                                    hasSelected ? (
                                      <span className="text-[11px] font-black text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded-md">✓ 已擔任</span>
                                    ) : (
                                      <span className="text-[11px] font-black text-emerald-600">+ 點此加派</span>
                                    )
                                  ) : (
                                    ensureArray(role.assignees).length === 0 && <span className="text-xs text-slate-300 font-bold">點此指派</span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {/* ================= 4. 學生通訊錄 ================= */}
        {activeTab === 'students' && (
          <div className="space-y-4">
            <div className="bg-white p-5 rounded-3xl shadow-sm border border-slate-200/80 flex flex-wrap justify-between items-center gap-3">
              <div>
                <h2 className="text-xl font-black text-slate-800">【{currentClass}】學生通訊錄（共 {sortedStudents.length} 人）</h2>
                <p className="text-xs font-bold text-slate-400 mt-0.5">本月 ({currentMonth}月) 壽星將自動標示 🎂 徽章</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {sortedStudents.length === 0 && (
                  <button onClick={() => { setStudents(SAMPLE_STUDENTS); showToast('✅ 已載入範例名單'); }} className="px-3.5 py-2 rounded-xl bg-amber-50 text-amber-700 border border-amber-200 font-black text-xs">✨ 載入範例名單</button>
                )}
                <button onClick={() => setShowBatchImport(!showBatchImport)} className="px-3.5 py-2 rounded-xl bg-sky-50 text-sky-700 border border-sky-200 font-black text-xs flex items-center gap-1"><Upload className="w-3.5 h-3.5" /> Excel 批次貼上</button>
                <button onClick={() => {
                  downloadCSV(`${currentClass}_通訊錄.csv`, ['座號', '姓名', '性別', '生日', '學生電話', '家長電話', '地址', '備註'],
                    sortedStudents.map(s => [s.number, s.name, s.gender, s.birthday, s.studentPhone, s.parentPhone, s.address, s.note]));
                  showToast('📥 已匯出通訊錄 CSV');
                }} className="px-3.5 py-2 rounded-xl bg-slate-100 text-slate-700 font-black text-xs flex items-center gap-1"><Download className="w-3.5 h-3.5" /> 匯出 CSV</button>
                <button onClick={() => setStudentModal({ isNew: true, number: '', name: '', gender: '女', birthday: '', studentPhone: '', parentPhone: '', parentLineId: '', address: '', note: '' })} className="px-4 py-2 rounded-xl bg-indigo-600 text-white font-black text-xs flex items-center gap-1"><UserPlus className="w-3.5 h-3.5" /> 新增學生</button>
              </div>
            </div>

            {showBatchImport && (
              <div className="bg-white p-5 rounded-3xl border-2 border-sky-200 space-y-3">
                <p className="text-xs font-bold text-sky-800 bg-sky-50 p-3 rounded-xl">請從 Excel 複製貼上（欄位順序：座號、姓名、性別、生日、學生電話、家長電話、地址、備註；只需座號與姓名即可匯入）：</p>
                <textarea rows="4" value={batchText} onChange={e => setBatchText(e.target.value)} placeholder={"1\t林小晴\t女\t2012/12/08\t0912-111-001\t0922-111-001\t臺北市..."} className="w-full border-2 border-slate-200 rounded-xl p-3 text-xs font-bold outline-none focus:border-sky-400" />
                <div className="flex justify-end gap-2">
                  <button onClick={() => setShowBatchImport(false)} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-600 font-bold text-xs">取消</button>
                  <button onClick={handleBatchImport} className="px-4 py-2 rounded-xl bg-sky-600 text-white font-black text-xs">解析並匯入</button>
                </div>
              </div>
            )}

            <div className="bg-white rounded-3xl shadow-sm border border-slate-200/80 overflow-x-auto">
              <table className="w-full text-sm text-left whitespace-nowrap">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-black text-slate-500">
                  <tr>
                    <th className="p-3.5 text-center">座號</th><th className="p-3.5">姓名</th><th className="p-3.5 text-center">性別</th>
                    <th className="p-3.5">生日</th><th className="p-3.5">學生電話</th><th className="p-3.5">家長電話</th>
                    <th className="p-3.5">地址</th><th className="p-3.5">備註</th><th className="p-3.5 text-center">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-bold text-slate-700">
                  {sortedStudents.map(s => (
                    <tr key={s.id} className="hover:bg-indigo-50/30">
                      <td className="p-3 text-center"><span className="px-2 py-1 rounded-lg bg-slate-100 font-black">{s.number}</span></td>
                      <td className="p-3 font-black text-slate-900">
                        {s.name}
                        {isBirthdayThisMonth(s.birthday) && <span className="ml-2 px-2 py-0.5 rounded-full text-[11px] bg-amber-100 text-amber-800">🎂 本月壽星</span>}
                      </td>
                      <td className="p-3 text-center"><span className={`px-2 py-0.5 rounded text-xs ${s.gender === '男' ? 'bg-sky-50 text-sky-700' : 'bg-pink-50 text-pink-700'}`}>{s.gender}</span></td>
                      <td className="p-3 text-slate-500">{s.birthday || '-'}</td>
                      <td className="p-3">{s.studentPhone || '-'}</td>
                      <td className="p-3 text-indigo-600">{s.parentPhone || '-'}</td>
                      <td className="p-3 max-w-[180px] truncate" title={s.address}>{s.address || '-'}</td>
                      <td className="p-3 text-slate-500">{s.note || '-'}</td>
                      <td className="p-3 text-center">
                        <div className="inline-flex gap-1">
                          <button onClick={() => setStudentModal({ ...s, isNew: false })} className="p-1.5 rounded-lg bg-indigo-50 text-indigo-600 hover:bg-indigo-600 hover:text-white"><Edit3 className="w-4 h-4" /></button>
                          <button onClick={() => openConfirm(`確定刪除 ${s.number}號 ${s.name}？`, () => {
                            setStudents(p => p.filter(x => x.id !== s.id));
                            setSeats(p => p.map(v => Number(v) === Number(s.number) ? null : v));
                          })} className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"><Trash2 className="w-4 h-4" /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {studentModal && (
              <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                <form onSubmit={handleSaveStudent} className="bg-white rounded-3xl p-6 max-w-lg w-full shadow-2xl space-y-4">
                  <h3 className="text-lg font-black text-slate-800">{studentModal.isNew ? '新增學生' : '編輯學生資料'}</h3>
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <label className="block"><span className="font-bold text-slate-500">座號 *</span><input type="number" required value={studentModal.number} onChange={e => setStudentModal({ ...studentModal, number: e.target.value })} className="mt-1 w-full border-2 border-slate-200 rounded-xl p-2 font-bold" /></label>
                    <label className="block"><span className="font-bold text-slate-500">姓名 *</span><input type="text" required value={studentModal.name} onChange={e => setStudentModal({ ...studentModal, name: e.target.value })} className="mt-1 w-full border-2 border-slate-200 rounded-xl p-2 font-bold" /></label>
                    <label className="block"><span className="font-bold text-slate-500">性別</span>
                      <select value={studentModal.gender} onChange={e => setStudentModal({ ...studentModal, gender: e.target.value })} className="mt-1 w-full border-2 border-slate-200 rounded-xl p-2 font-bold">
                        <option value="女">女</option><option value="男">男</option>
                      </select>
                    </label>
                    <label className="block"><span className="font-bold text-slate-500">生日</span><input type="text" placeholder="2012/05/01" value={studentModal.birthday} onChange={e => setStudentModal({ ...studentModal, birthday: e.target.value })} className="mt-1 w-full border-2 border-slate-200 rounded-xl p-2 font-bold" /></label>
                    <label className="block"><span className="font-bold text-slate-500">學生電話</span><input type="text" value={studentModal.studentPhone} onChange={e => setStudentModal({ ...studentModal, studentPhone: e.target.value })} className="mt-1 w-full border-2 border-slate-200 rounded-xl p-2 font-bold" /></label>
                    <label className="block"><span className="font-bold text-slate-500">家長電話</span><input type="text" value={studentModal.parentPhone} onChange={e => setStudentModal({ ...studentModal, parentPhone: e.target.value })} className="mt-1 w-full border-2 border-slate-200 rounded-xl p-2 font-bold" /></label>
                    <label className="block col-span-2"><span className="font-bold text-slate-500">家長 LINE User ID（選填，若由 GAS 對應表管理可留空）</span><input type="text" placeholder="例如：U1234567890abcdef..." value={studentModal.parentLineId || ''} onChange={e => setStudentModal({ ...studentModal, parentLineId: e.target.value })} className="mt-1 w-full border-2 border-slate-200 rounded-xl p-2 font-bold" /></label>
                    <label className="block col-span-2"><span className="font-bold text-slate-500">地址</span><input type="text" value={studentModal.address} onChange={e => setStudentModal({ ...studentModal, address: e.target.value })} className="mt-1 w-full border-2 border-slate-200 rounded-xl p-2 font-bold" /></label>
                    <label className="block col-span-2"><span className="font-bold text-slate-500">備註</span><input type="text" value={studentModal.note} onChange={e => setStudentModal({ ...studentModal, note: e.target.value })} className="mt-1 w-full border-2 border-slate-200 rounded-xl p-2 font-bold" /></label>
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <button type="button" onClick={() => setStudentModal(null)} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-600 font-bold text-sm">取消</button>
                    <button type="submit" className="px-5 py-2 rounded-xl bg-indigo-600 text-white font-bold text-sm">儲存</button>
                  </div>
                </form>
              </div>
            )}
          </div>
        )}

        {/* ================= 5. 輔導紀錄 ================= */}
        {activeTab === 'counseling' && !isCounselingUnlocked && (
          <div className="min-h-[62vh] flex items-center justify-center p-4">
            <form onSubmit={handleUnlockCounseling} className="bg-white rounded-3xl p-7 max-w-sm w-full shadow-lg border-2 border-[#C09D9B] space-y-4 text-center">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-[#F5ECEC] text-[#976666] flex items-center justify-center shadow-sm">
                <Shield className="w-7 h-7" />
              </div>
              <div className="space-y-1">
                <h2 className="text-lg font-black text-slate-800">🔒 【{currentClass}】輔導紀錄二級保護</h2>
                <p className="text-xs font-bold text-slate-500">
                  此區包含【{currentClass}】個別輔導與 B表隱私資料，各班密碼各自獨立，請輸入本班專屬二級密碼解鎖。
                </p>
                {!currentCounselingPassword && (
                  <p className="text-[11px] font-black text-[#835555] bg-[#F5ECEC] py-1 px-2.5 rounded-lg inline-block mt-1">
                    初次使用預設二級密碼：0000（進入後可為本班獨立修改）
                  </p>
                )}
              </div>
              <div className="space-y-2 text-left">
                <input
                  type="password"
                  autoFocus
                  required
                  value={counselUnlockInput}
                  onChange={e => setCounselUnlockInput(e.target.value)}
                  placeholder={`請輸入【${currentClass}】輔導二級密碼`}
                  className="w-full border-2 border-slate-200 rounded-xl p-3 text-center text-base font-black tracking-widest outline-none focus:border-[#976666]"
                />
                {counselUnlockError && (
                  <p className="text-xs font-bold text-rose-600 bg-rose-50 p-2 rounded-xl text-center">{counselUnlockError}</p>
                )}
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-[#976666] hover:bg-[#7F5252] text-white font-black text-sm shadow-md transition"
              >
                驗證並開啟輔導紀錄
              </button>
            </form>
          </div>
        )}

        {activeTab === 'counseling' && isCounselingUnlocked && (
          <div className="flex flex-col lg:flex-row gap-6">
            <div className="w-full lg:w-72 bg-white rounded-3xl shadow-sm border border-slate-200/80 p-4 flex flex-col gap-3 shrink-0">
              <div className="flex items-center justify-between">
                <h3 className="font-black text-base text-slate-800 flex items-center gap-2">
                  <ClipboardList className="w-5 h-5 text-indigo-500" /> 選擇學生
                </h3>
                <span className="text-xs font-black text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-lg">
                  共 {counselingRecords.length} 筆
                </span>
              </div>

              <button
                onClick={() => { setCounselStudent(null); setEditingCounselId(null); }}
                className={`w-full p-2.5 rounded-2xl text-xs font-black border-2 text-left transition flex items-center justify-between ${
                  counselStudent === null ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm' : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-indigo-300'
                }`}
              >
                <span>📋 全班全部紀錄總覽</span>
                <span className={`px-1.5 py-0.5 rounded-md text-[11px] ${counselStudent === null ? 'bg-white/20 text-white' : 'bg-white text-indigo-600'}`}>
                  {counselingRecords.length}
                </span>
              </button>

              <div className="space-y-1.5 max-h-[540px] overflow-y-auto pr-1">
                {sortedStudents.map(s => {
                  const cnt = counselingRecords.filter(
                    r => String(r.studentNum) === String(s.number) || ensureArray(r.related).some(n => String(n) === String(s.number))
                  ).length;
                  const active = counselStudent === s.number;
                  return (
                    <button
                      key={s.id}
                      onClick={() => {
                        setCounselStudent(s.number);
                        setEditingCounselId(null);
                        setCounselForm(prev => ({ ...prev, studentNum: s.number }));
                      }}
                      className={`w-full px-3 py-2 rounded-xl text-xs font-black border-2 flex items-center justify-between transition ${
                        active ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white border-slate-200 text-slate-700 hover:border-indigo-300'
                      }`}
                    >
                      <span>{s.number}號 {s.name}</span>
                      {cnt > 0 && (
                        <span className={`px-1.5 py-0.5 rounded-md text-[11px] ${active ? 'bg-white/20 text-white' : 'bg-indigo-50 text-indigo-600'}`}>
                          {cnt}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex-1 bg-white rounded-3xl shadow-sm border border-slate-200/80 p-5 space-y-5 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <h2 className="text-lg font-black text-slate-800">
                    {counselStudent !== null
                      ? `📝 ${counselStudent}號 ${students.find(s => Number(s.number) === Number(counselStudent))?.name || ''} 輔導紀錄`
                      : `📋 【${currentClass}】全班輔導紀錄總覽`}
                  </h2>
                  <p className="text-xs font-bold text-slate-400">支援日常／正式 B表分類、關聯學生同步與未歸類快速歸位</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button onClick={() => { setNewCounselPwdInput(''); setShowChangeCounselPwdModal(true); }} className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-black text-xs flex items-center gap-1">
                    <KeyRound className="w-3.5 h-3.5" /> 修改本班二級密碼
                  </button>
                  <button onClick={() => { setIsCounselingUnlocked(false); showToast('🔒 已上鎖輔導紀錄'); }} className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-black text-xs flex items-center gap-1">
                    <Lock className="w-3.5 h-3.5" /> 立即上鎖
                  </button>
                  <button onClick={() => handleExportCounselCSV(false)} className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-black text-xs flex items-center gap-1">
                    <Download className="w-3.5 h-3.5" /> 匯出全紀錄
                  </button>
                  <button onClick={() => handleExportCounselCSV(true)} className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-black text-xs flex items-center gap-1">
                    <Download className="w-3.5 h-3.5" /> 僅匯出 B表
                  </button>
                </div>
              </div>

              {(counselStudent !== null || editingCounselId !== null) && (
                <form onSubmit={handleSaveCounsel} className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-3">
                  <div className="flex flex-wrap gap-3 items-center justify-between">
                    <div className="flex flex-wrap gap-2 items-center">
                      <select
                        value={counselForm.studentNum ?? counselStudent ?? ''}
                        onChange={e => setCounselForm({ ...counselForm, studentNum: e.target.value ? Number(e.target.value) : null })}
                        className="bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-sm font-black text-indigo-700"
                      >
                        <option value="">-- 選擇主學生 --</option>
                        {sortedStudents.map(s => (
                          <option key={s.id} value={s.number}>{s.number}號 {s.name}</option>
                        ))}
                      </select>
                      <input type="date" value={counselForm.date} onChange={e => setCounselForm({ ...counselForm, date: e.target.value })} className="bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-sm font-bold" />
                      <div className="inline-flex bg-white p-1 rounded-xl border border-slate-200">
                        {['日常', 'B表'].map(t => (
                          <button key={t} type="button" onClick={() => setCounselForm({ ...counselForm, type: t })} className={`px-3 py-1 rounded-lg text-xs font-black ${counselForm.type === t ? 'bg-indigo-600 text-white' : 'text-slate-500'}`}>{t === 'B表' ? '📝 正式 B表' : '🍵 日常紀錄'}</button>
                        ))}
                      </div>
                    </div>
                    {editingCounselId && (
                      <button type="button" onClick={() => { setEditingCounselId(null); setCounselForm({ date: getTodayStr(), type: '日常', content: '', action: '', related: [], studentNum: null }); }} className="text-xs font-bold text-slate-500 hover:text-rose-600">取消編輯</button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <textarea rows="2" placeholder="事件摘要 / 輔導內容..." value={counselForm.content} onChange={e => setCounselForm({ ...counselForm, content: e.target.value })} className="bg-white border border-slate-200 rounded-xl p-2.5 text-sm font-bold outline-none focus:border-indigo-400" />
                    <textarea rows="2" placeholder="後續處理 / 追蹤..." value={counselForm.action} onChange={e => setCounselForm({ ...counselForm, action: e.target.value })} className="bg-white border border-slate-200 rounded-xl p-2.5 text-sm font-bold outline-none focus:border-indigo-400" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-500 mb-1">關聯學生（同步顯示於對方紀錄）：</div>
                    <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto bg-white p-2 rounded-xl border border-slate-200">
                      {sortedStudents.filter(s => s.number !== (counselForm.studentNum ?? counselStudent)).map(s => {
                        const on = counselForm.related.includes(s.number);
                        return (
                          <button key={s.id} type="button" onClick={() => setCounselForm(p => ({ ...p, related: on ? p.related.filter(n => n !== s.number) : [...p.related, s.number] }))} className={`px-2 py-0.5 rounded-lg text-xs font-bold border ${on ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-slate-50 text-slate-600 border-slate-200'}`}>
                            {s.number} {s.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <button type="submit" className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-sm">{editingCounselId ? '儲存修改' : '新增紀錄'}</button>
                </form>
              )}

              <div className="space-y-3">
                <div className="flex flex-wrap justify-between items-center gap-2">
                  <span className="font-black text-sm text-slate-700">{counselStudent !== null ? '歷程紀錄' : '點選左側學生可新增紀錄；以下為全班所有已存紀錄'}</span>
                  <div className="inline-flex bg-slate-100 p-1 rounded-xl">
                    {['全部', '日常', 'B表', '未歸類'].map(f => (
                      <button key={f} onClick={() => setCounselFilter(f)} className={`px-3 py-1 rounded-lg text-xs font-black ${counselFilter === f ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500'}`}>{f}</button>
                    ))}
                  </div>
                </div>
                {(() => {
                  const isUncategorized = (r) => !students.some(s => String(s.number) === String(r.studentNum));
                  const visibleRecords = counselingRecords
                    .filter(r => counselStudent === null
                      ? true
                      : String(r.studentNum) === String(counselStudent) || ensureArray(r.related).some(n => String(n) === String(counselStudent)))
                    .filter(r => {
                      if (counselFilter === '全部') return true;
                      if (counselFilter === '未歸類') return isUncategorized(r);
                      return r.type === counselFilter;
                    });

                  if (visibleRecords.length === 0) {
                    return <div className="text-center py-10 text-xs font-bold text-slate-400">目前尚無符合條件的輔導紀錄</div>;
                  }

                  return visibleRecords.map(rec => {
                    const mainStu = students.find(s => String(s.number) === String(rec.studentNum));
                    return (
                      <div key={rec.id} className={`p-4 rounded-2xl border ${!mainStu ? 'border-2 border-amber-300 bg-amber-50/30' : rec.type === 'B表' ? 'border-l-4 border-l-indigo-500 border-slate-200' : 'border-slate-200'}`}>
                        <div className="flex flex-wrap justify-between items-center gap-2 mb-1.5">
                          <div className="flex flex-wrap items-center gap-2 text-xs font-black">
                            {mainStu ? (
                              <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                                {mainStu.number}號 {mainStu.name}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5">
                                <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-700 border border-rose-200">
                                  ⚠️ 未歸類 ({rec.studentNum ? String(rec.studentNum) : '無座號'})
                                </span>
                                <select
                                  defaultValue=""
                                  onChange={e => handleQuickAssignCounsel(rec.id, e.target.value)}
                                  className="bg-white border border-indigo-300 rounded-lg px-2 py-0.5 text-xs font-bold text-indigo-700 outline-none"
                                >
                                  <option value="">快速歸類給...</option>
                                  {sortedStudents.map(s => <option key={s.id} value={s.number}>{s.number}號 {s.name}</option>)}
                                </select>
                              </span>
                            )}
                            <span className={`px-2 py-0.5 rounded ${rec.type === 'B表' ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-100 text-slate-600'}`}>{rec.type}</span>
                            <span className="text-slate-400">{rec.date}</span>
                          </div>
                          <div className="flex gap-1">
                            <button onClick={() => {
                              setEditingCounselId(rec.id);
                              setCounselForm({
                                date: rec.date,
                                type: rec.type,
                                content: rec.content,
                                action: rec.action,
                                related: ensureArray(rec.related),
                                studentNum: mainStu ? mainStu.number : null
                              });
                            }} title="編輯／修改所屬學生" className="p-1 text-slate-400 hover:text-indigo-600"><Edit3 className="w-4 h-4" /></button>
                            <button onClick={() => openConfirm('刪除此筆紀錄？', () => setCounselingRecords(p => p.filter(x => x.id !== rec.id)))} className="p-1 text-slate-400 hover:text-rose-500"><Trash2 className="w-4 h-4" /></button>
                          </div>
                        </div>
                        <p className="text-sm font-bold text-slate-800 whitespace-pre-wrap">{rec.content}</p>
                        {rec.action && <p className="text-xs font-bold text-slate-500 mt-1 bg-slate-50 p-2 rounded-lg">後續：{rec.action}</p>}
                      </div>
                    );
                  });
                })()}
              </div>
            </div>

            {showChangeCounselPwdModal && (
              <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                <form onSubmit={handleSaveNewCounselPwd} className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-black text-slate-800 flex items-center gap-1.5">
                      <KeyRound className="w-4 h-4 text-[#976666]" /> 設定【{currentClass}】輔導二級密碼
                    </h3>
                    <button type="button" onClick={() => setShowChangeCounselPwdModal(false)} className="p-1 text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
                  </div>
                  <p className="text-xs font-bold text-slate-500">此密碼僅適用於【{currentClass}】，獨立於其他班級與後台登入密碼；每次點進「輔導紀錄」皆需輸入解鎖。</p>
                  <input
                    type="password"
                    autoFocus
                    required
                    value={newCounselPwdInput}
                    onChange={e => setNewCounselPwdInput(e.target.value)}
                    placeholder={`請輸入【${currentClass}】新的輔導二級密碼`}
                    className="w-full border-2 border-slate-200 rounded-xl p-2.5 font-bold outline-none focus:border-[#976666]"
                  />
                  <div className="flex justify-end gap-2 pt-1">
                    <button type="button" onClick={() => setShowChangeCounselPwdModal(false)} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-600 font-bold text-sm">取消</button>
                    <button type="submit" className="px-5 py-2 rounded-xl bg-[#976666] hover:bg-[#7F5252] text-white font-black text-sm">儲存密碼</button>
                  </div>
                </form>
              </div>
            )}
          </div>
        )}

        {/* ================= 6. 列印中心 ================= */}
        {activeTab === 'print' && (
          <div className="space-y-5">
            <div className="bg-white p-5 rounded-3xl shadow-sm border border-slate-200/80 no-print space-y-4">
              <div className="flex flex-wrap justify-between items-center gap-3">
                <div className="inline-flex flex-wrap bg-slate-100 p-1 rounded-2xl gap-1">
                  <button onClick={() => setPrintMode('seating')} className={`px-4 py-2 rounded-xl font-black text-xs sm:text-sm ${printMode === 'seating' ? 'bg-indigo-600 text-white' : 'text-slate-600'}`}>座位表 (A4 橫式)</button>
                  <button onClick={() => setPrintMode('cadre')} className={`px-4 py-2 rounded-xl font-black text-xs sm:text-sm ${printMode === 'cadre' ? 'bg-indigo-600 text-white' : 'text-slate-600'}`}>班級幹部 (A4 直式)</button>
                  <button onClick={() => setPrintMode('rep')} className={`px-4 py-2 rounded-xl font-black text-xs sm:text-sm ${printMode === 'rep' ? 'bg-indigo-600 text-white' : 'text-slate-600'}`}>各科小老師 (A4 直式)</button>
                  <button onClick={() => setPrintMode('sweep')} className={`px-4 py-2 rounded-xl font-black text-xs sm:text-sm ${printMode === 'sweep' ? 'bg-indigo-600 text-white' : 'text-slate-600'}`}>掃地工作 (A4 直式)</button>
                </div>
                <button onClick={() => window.print()} className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-sky-600 text-white font-black text-sm flex items-center gap-2 shadow-md">
                  <Printer className="w-4 h-4" /> 立即列印
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-indigo-50/70 p-3.5 rounded-2xl border border-indigo-100 items-end">
                <div>
                  <label className="block text-xs font-black text-indigo-900 mb-1">自訂列印標題</label>
                  <input type="text" value={customPrintTitle} onChange={e => setCustomPrintTitle(e.target.value)} className="w-full bg-white border border-indigo-200 rounded-xl px-3 py-2 text-sm font-bold outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-black text-indigo-900 mb-1">製表日期</label>
                  <input type="text" value={printDate} onChange={e => setPrintDate(e.target.value)} className="w-full bg-white border border-indigo-200 rounded-xl px-3 py-2 text-sm font-bold outline-none" />
                </div>
                {printMode === 'seating' && (
                  <button onClick={() => setPrintTeacherView(v => !v)} className={`py-2 px-4 rounded-xl font-black text-xs border-2 ${printTeacherView ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-indigo-700 border-indigo-200'}`}>
                    {printTeacherView ? '👩‍🏫 老師講台視角（講台在下）' : '🧑‍🎓 學生視角（講台在上）'}
                  </button>
                )}
              </div>
            </div>

            <div className={`print-page mx-auto bg-white border border-slate-300 shadow-xl rounded-2xl p-6 sm:p-8 ${printMode === 'seating' ? 'w-full max-w-[297mm]' : 'w-full max-w-[210mm]'}`}>
              <div className="flex justify-between items-end border-b-[3px] border-slate-800 pb-2.5 mb-4">
                <div>
                  <h1 className="text-2xl font-black text-slate-900 tracking-widest">{customPrintTitle}</h1>
                  <h2 className="text-sm font-black text-slate-500 tracking-widest mt-0.5">
                    {printMode === 'seating' ? `班級座位表${printTeacherView ? '（老師講台視角）' : ''}` : printMode === 'cadre' ? '班級幹部名單' : printMode === 'rep' ? '各科小老師名單' : '掃地工作分配表'}
                  </h2>
                </div>
                <span className="text-xs font-bold text-slate-500">製表日期：{printDate}</span>
              </div>

              {printMode === 'seating' && (
                <div className={`flex flex-col items-center w-full ${printTeacherView ? 'rotate-180' : ''}`}>
                  <div className="mb-4">
                    <div className={`inline-block bg-slate-800 text-white px-14 py-1.5 rounded-b-2xl font-black tracking-[0.4em] text-sm border-t-4 border-indigo-500 ${printTeacherView ? 'rotate-180' : ''}`}>黑板 / 講台</div>
                  </div>
                  <div className="grid gap-2.5 w-full" style={{ gridTemplateColumns: `repeat(${layout.gridCols}, minmax(0, 1fr))` }}>
                    {Array.from({ length: layout.gridRows * layout.gridCols }).map((_, idx) => {
                      const num = seats[idx];
                      const stu = num !== null ? students.find(s => Number(s.number) === Number(num)) : null;
                      const isBlocked = layout.blockedSeats?.includes(idx);
                      return (
                        <div key={idx} className={`h-20 rounded-xl border-2 flex flex-col items-center justify-center ${printTeacherView ? 'rotate-180' : ''} ${isBlocked ? 'border-transparent' : stu ? (stu.gender === '男' ? 'border-sky-400 bg-sky-50/40' : 'border-pink-400 bg-pink-50/40') : 'border-dashed border-slate-300'}`}>
                          {!isBlocked && stu && (
                            <>
                              <span className={`text-base font-black ${stu.gender === '男' ? 'text-sky-800' : 'text-pink-800'}`}>{stu.number}</span>
                              <span className="text-sm font-black text-slate-900 mt-0.5">{stu.name}</span>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {printMode === 'cadre' && (
                <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                  {roles.filter(r => r.type === '幹部').map(r => <PrintableRoleCard key={r.id} role={r} students={students} />)}
                </div>
              )}

              {printMode === 'rep' && (
                <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                  {roles.filter(r => r.type === '小老師').map(r => <PrintableRoleCard key={r.id} role={r} students={students} />)}
                </div>
              )}

              {printMode === 'sweep' && (
                <div>
                  <div className="flex justify-center gap-10 mb-4 pb-3 border-b-2 border-dashed border-slate-200">
                    <div className="text-center">
                      <div className="text-emerald-700 font-black text-xs bg-emerald-50 border border-emerald-200 px-4 py-1 rounded-full mb-1">正衛生股長</div>
                      <div className="text-sm font-black text-slate-800">{formatLeader(mainHygiene)}</div>
                    </div>
                    <div className="w-px bg-slate-200"></div>
                    <div className="text-center">
                      <div className="text-emerald-700 font-black text-xs bg-emerald-50 border border-emerald-200 px-4 py-1 rounded-full mb-1">副衛生股長</div>
                      <div className="text-sm font-black text-slate-800">{formatLeader(viceHygiene)}</div>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-5">
                    <div>
                      <h3 className="text-sm font-black text-emerald-900 bg-emerald-50 border-b-2 border-emerald-500 py-1.5 text-center rounded-t-lg mb-2">內掃區域</h3>
                      {sweeps.filter(s => s.type === '內掃').map(s => <PrintableRoleCard key={s.id} role={s} students={students} />)}
                    </div>
                    <div>
                      <h3 className="text-sm font-black text-teal-900 bg-teal-50 border-b-2 border-teal-500 py-1.5 text-center rounded-t-lg mb-2">外掃區域</h3>
                      {sweeps.filter(s => s.type === '外掃').map(s => <PrintableRoleCard key={s.id} role={s} students={students} />)}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
