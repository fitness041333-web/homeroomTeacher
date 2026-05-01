import React, { useState, useEffect, useMemo } from 'react';
import {
  Printer,
  Users,
  LayoutGrid,
  Plus,
  Edit,
  Edit3,
  ArrowUp,
  ArrowDown,
  RefreshCw,
  Settings,
  Settings2,
  CheckCircle2,
  Trash2,
  FileText,
  Info,
  Bookmark,
  Cloud,
  ArrowRight,
  Download,
  Upload,
  LineChart,
  Briefcase,
  Trash,
  Sparkles,
  BookOpen,
  Check,
} from 'lucide-react';

import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, onAuthStateChanged } from 'firebase/auth';
import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  onSnapshot,
} from 'firebase/firestore';

// Firebase 設定
const firebaseConfig = {
  apiKey: 'AIzaSyBdpkxdgH5K0DyeAT_e_MBvSqTd3qf6gHU',
  authDomain: 'homeroom-f1140.firebaseapp.com',
  projectId: 'homeroom-f1140',
  storageBucket: 'homeroom-f1140.firebasestorage.app',
  messagingSenderId: '991467323696',
  appId: '1:991467323696:web:b85e15ce4533e3127808f5',
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const APP_ID = 'homeroom-master-db';

// 預設資料
const initialSemesters = [
  '114學年度第一學期',
  '114學年度第二學期',
  '七年級全學年(推薦)',
];
const initialClasses = ['703班', '704班'];
const initialMockStudents = [
  { id: 1, number: 1, name: '王小明', gender: 'F' },
  { id: 2, number: 2, name: '李大華', gender: 'F' },
  { id: 21, number: 21, name: '彭裕翔', gender: 'M' },
  { id: 22, number: 22, name: '周杰倫', gender: 'M' },
  { id: 33, number: 33, name: '蔡洧呈', gender: 'M' },
];
const initialExams = [
  { id: 'exam-1', name: '一上第一次', customColName: '平時加分' },
  { id: 'exam-2', name: '一下第一次', customColName: '平時加分' },
];
const initialScoresDB = {
  'exam-1': {
    33: {
      chi_choice: 40,
      chi_written: 20,
      eng_choice: 50,
      eng_written: 20,
      math: 40,
      sci: 40,
      soc: 50,
      comp: 4,
    },
    1: {
      chi_choice: 60,
      chi_written: 20,
      eng_choice: 70,
      eng_written: 20,
      math: 70,
      sci: 80,
      soc: 80,
      comp: 5,
    },
    21: {
      chi_choice: 30,
      chi_written: 10,
      eng_choice: 30,
      eng_written: 10,
      math: 30,
      sci: 35,
      soc: 40,
      comp: 3,
    },
  },
  'exam-2': {
    33: {
      chi_choice: 53,
      chi_written: 28,
      eng_choice: 61,
      eng_written: 26,
      math: 32,
      sci: 54,
      soc: 64,
      comp: 6,
      school_rank: 120,
      pr: 75,
      custom1: 85,
    },
    1: {
      chi_choice: 70,
      chi_written: 20,
      eng_choice: 80,
      eng_written: 15,
      math: 88,
      sci: 90,
      soc: 92,
      comp: 5,
      school_rank: 15,
      pr: 98,
      custom1: 95,
    },
    21: {
      chi_choice: 40,
      chi_written: 10,
      eng_choice: 40,
      eng_written: 10,
      math: 40,
      sci: 45,
      soc: 50,
      comp: 3,
      school_rank: 350,
      pr: 25,
      custom1: 60,
    },
  },
};

const v = (val) =>
  (typeof val === 'number' || typeof val === 'string') && val !== ''
    ? val
    : '-';

// 🛡️ 防彈級資料淨化器：解決 Firebase 陣列退化成物件導致 React 崩潰的致命 Bug
const ensureArray = (val, fallback = []) => {
  if (Array.isArray(val)) return val;
  if (val && typeof val === 'object') return Object.values(val);
  return fallback;
};

const extractNumSafely = (val) => {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'object') {
    let n = val.number !== undefined ? val.number : val.id;
    return n !== undefined ? Number(n) : null;
  }
  const num = Number(val);
  return isNaN(num) ? null : num;
};

const getSafeStudent = (val, students) => {
  const n = extractNumSafely(val);
  if (n === null) return null;
  const found = students.find((s) => Number(s.number) === n);
  return found || { number: n, name: '未知', gender: 'M' };
};

const calculateDerivedScores = (rawScores = {}, students = []) => {
  let calculated = [];
  students.forEach((student) => {
    const raw = rawScores[student.number] || {};
    const chi = (Number(raw.chi_choice) || 0) + (Number(raw.chi_written) || 0);
    const eng = (Number(raw.eng_choice) || 0) + (Number(raw.eng_written) || 0);
    const math = Number(raw.math) || 0;
    const sci = Number(raw.sci) || 0;
    const soc = Number(raw.soc) || 0;
    const comp =
      raw.comp !== undefined && raw.comp !== '' ? Number(raw.comp) : null;
    const school_rank =
      raw.school_rank !== undefined && raw.school_rank !== ''
        ? Number(raw.school_rank)
        : null;
    const pr = raw.pr !== undefined && raw.pr !== '' ? Number(raw.pr) : null;
    const custom1 =
      raw.custom1 !== undefined && raw.custom1 !== ''
        ? Number(raw.custom1)
        : null;
    const total = chi + eng + math + sci + soc;
    const avg = total > 0 ? (total / 5).toFixed(2) : 0;
    const hasData =
      Object.keys(raw).some((k) =>
        [
          'chi_choice',
          'chi_written',
          'eng_choice',
          'eng_written',
          'math',
          'sci',
          'soc',
        ].includes(k)
      ) && total > 0;
    calculated.push({
      studentNumber: student.number,
      studentName: student.name,
      raw,
      chi,
      eng,
      math,
      sci,
      soc,
      comp,
      school_rank,
      pr,
      custom1,
      total,
      avg: Number(avg),
      hasData,
    });
  });
  const validStudents = calculated
    .filter((s) => s.hasData)
    .sort((a, b) => b.total - a.total);
  validStudents.forEach((s, index) => {
    s.rank =
      index > 0 && s.total === validStudents[index - 1].total
        ? validStudents[index - 1].rank
        : index + 1;
  });
  const resultMap = {};
  calculated.forEach((s) => (resultMap[s.studentNumber] = s));
  return { list: calculated, map: resultMap };
};

const calculateClassStats = (processedList = []) => {
  const validList = processedList.filter((s) => s.hasData);
  const count = validList.length || 1;
  let sum = { chi: 0, eng: 0, math: 0, sci: 0, soc: 0, avg: 0 };
  let max = {
    chi_choice: 0,
    chi_written: 0,
    chi: 0,
    eng_choice: 0,
    eng_written: 0,
    eng: 0,
    math: 0,
    sci: 0,
    soc: 0,
  };
  let ranges = {
    '90~100': { chi: 0, eng: 0, math: 0, sci: 0, soc: 0 },
    '80~89': { chi: 0, eng: 0, math: 0, sci: 0, soc: 0 },
    '70~79': { chi: 0, eng: 0, math: 0, sci: 0, soc: 0 },
    '60~69': { chi: 0, eng: 0, math: 0, sci: 0, soc: 0 },
    '0 ~ 59': { chi: 0, eng: 0, math: 0, sci: 0, soc: 0 },
  };

  const addToRange = (s, val) => {
    if (val >= 90) ranges['90~100'][s]++;
    else if (val >= 80) ranges['80~89'][s]++;
    else if (val >= 70) ranges['70~79'][s]++;
    else if (val >= 60) ranges['60~69'][s]++;
    else ranges['0 ~ 59'][s]++;
  };

  validList.forEach((s) => {
    sum.chi += s.chi;
    sum.eng += s.eng;
    sum.math += s.math;
    sum.sci += s.sci;
    sum.soc += s.soc;
    sum.avg += s.avg;
    max.chi_choice = Math.max(max.chi_choice, s.raw.chi_choice || 0);
    max.chi_written = Math.max(max.chi_written, s.raw.chi_written || 0);
    max.chi = Math.max(max.chi, s.chi);
    max.eng_choice = Math.max(max.eng_choice, s.raw.eng_choice || 0);
    max.eng_written = Math.max(max.eng_written, s.raw.eng_written || 0);
    max.eng = Math.max(max.eng, s.eng);
    max.math = Math.max(max.math, s.math);
    max.sci = Math.max(max.sci, s.sci);
    max.soc = Math.max(max.soc, s.soc);
    addToRange('chi', s.chi);
    addToRange('eng', s.eng);
    addToRange('math', s.math);
    addToRange('sci', s.sci);
    addToRange('soc', s.soc);
  });
  return {
    totalCount: validList.length,
    max,
    avg: {
      chi_choice: ((sum.chi / count) * 0.7).toFixed(1),
      chi_written: ((sum.chi / count) * 0.3).toFixed(1),
      chi: (sum.chi / count).toFixed(1),
      eng_choice: ((sum.eng / count) * 0.7).toFixed(1),
      eng_written: ((sum.eng / count) * 0.3).toFixed(1),
      eng: (sum.eng / count).toFixed(1),
      math: (sum.math / count).toFixed(1),
      sci: (sum.sci / count).toFixed(1),
      soc: (sum.soc / count).toFixed(1),
      totalAvg: (sum.avg / count).toFixed(1),
    },
    ranges: Object.entries(ranges).map(([label, data]) => ({ label, ...data })),
  };
};

const checkScoreInRange = (score, label) => {
  if (score === null || score === undefined || score === '-' || score === '')
    return false;
  const n = Number(score);
  if (label === '90~100' && n >= 90) return true;
  if (label === '80~89' && n >= 80 && n < 90) return true;
  if (label === '70~79' && n >= 70 && n < 80) return true;
  if (label === '60~69' && n >= 60 && n < 70) return true;
  if (label === '0 ~ 59' && n < 60) return true;
  return false;
};

// 🎯 SVG 極致滿版雷達圖 (無標題，極致置中與放大)
const RadarChart = ({ data1, data2, classAvg }) => {
  const center = 120,
    radius = 95;
  const subjects = ['國文', '英文', '數學', '自然', '社會'];
  const getPoint = (val, i) => {
    const angle = (Math.PI * 2 * i) / 5 - Math.PI / 2;
    const distance = ((val || 0) / 100) * radius;
    return {
      x: center + Math.cos(angle) * distance,
      y: center + Math.sin(angle) * distance,
    };
  };
  const getPts = (src) =>
    subjects
      .map((sub, i) =>
        getPoint(
          src?.[
            sub === '國文'
              ? 'chi'
              : sub === '英文'
              ? 'eng'
              : sub === '數學'
              ? 'math'
              : sub === '自然'
              ? 'sci'
              : 'soc'
          ],
          i
        )
      )
      .map((p) => `${p.x},${p.y}`)
      .join(' ');

  return (
    <svg
      viewBox="0 0 240 240"
      preserveAspectRatio="xMidYMid meet"
      className="w-full h-full overflow-visible mx-auto block max-h-[260px]"
    >
      {[20, 40, 60, 80, 100].map((l) => (
        <polygon
          key={l}
          points={subjects
            .map((_, i) => getPoint(l, i))
            .map((p) => `${p.x},${p.y}`)
            .join(' ')}
          fill="none"
          stroke="#e2e8f0"
          strokeWidth="1.5"
        />
      ))}
      {subjects.map((sub, i) => {
        const lp = getPoint(120, i),
          ep = getPoint(100, i);
        return (
          <g key={sub}>
            <line
              x1={center}
              y1={center}
              x2={ep.x}
              y2={ep.y}
              stroke="#cbd5e1"
              strokeWidth="1.5"
            />
            <text
              x={lp.x}
              y={lp.y}
              textAnchor="middle"
              dominantBaseline="middle"
              className="text-[13px] font-black fill-slate-700 tracking-widest"
            >
              {sub}
            </text>
          </g>
        );
      })}
      {data2?.total > 0 && (
        <polygon
          points={getPts(data2)}
          fill="rgba(156, 163, 175, 0.15)"
          stroke="#9ca3af"
          strokeWidth="2.5"
          strokeDasharray="4,4"
        />
      )}
      {classAvg && (
        <polygon
          points={getPts(classAvg)}
          fill="none"
          stroke="#3b82f6"
          strokeWidth="2.5"
          strokeDasharray="3,5"
        />
      )}
      {data1?.total > 0 && (
        <polygon
          points={getPts(data1)}
          fill="rgba(249, 115, 22, 0.3)"
          stroke="#ea580c"
          strokeWidth="3"
        />
      )}
      {data1?.total > 0 &&
        subjects.map((sub, i) => {
          const pt = getPoint(
            data1[
              sub === '國文'
                ? 'chi'
                : sub === '英文'
                ? 'eng'
                : sub === '數學'
                ? 'math'
                : sub === '自然'
                ? 'sci'
                : 'soc'
            ],
            i
          );
          return (
            <circle key={sub} cx={pt.x} cy={pt.y} r="4.5" fill="#ea580c" />
          );
        })}
    </svg>
  );
};

// 📈 SVG 全科合併分析大圖表 (絕對縮放設計，滿滿佔滿版面)
const MultiTrendChart = ({ studentNumber, exams, scoresDB }) => {
  const metrics = [
    { key: 'total', name: '總分', color: '#ea580c', shape: 'circle' },
    { key: 'chi', name: '國文', color: '#ef4444', shape: 'triangle' },
    { key: 'eng', name: '英文', color: '#3b82f6', shape: 'square' },
    { key: 'math', name: '數學', color: '#8b5cf6', shape: 'diamond' },
    { key: 'sci', name: '自然', color: '#10b981', shape: 'cross' },
    { key: 'soc', name: '社會', color: '#f59e0b', shape: 'star' },
  ];

  const validExams = exams
    .map((ex) => {
      const raw = scoresDB[ex.id]?.[studentNumber];
      if (!raw) return null;
      let vals = { name: ex.name };
      let hasAnyData = false;
      metrics.forEach((m) => {
        if (m.key === 'total') {
          const t = [
            'chi_choice',
            'chi_written',
            'eng_choice',
            'eng_written',
            'math',
            'sci',
            'soc',
          ].reduce((acc, k) => acc + (Number(raw[k]) || 0), 0);
          vals.total = t;
          vals.total_scaled = t / 5; // 總分縮放至 100 基準線
          if (t > 0) hasAnyData = true;
        } else {
          if (m.key === 'chi')
            vals.chi =
              (Number(raw.chi_choice) || 0) + (Number(raw.chi_written) || 0);
          else if (m.key === 'eng')
            vals.eng =
              (Number(raw.eng_choice) || 0) + (Number(raw.eng_written) || 0);
          else vals[m.key] = Number(raw[m.key]) || 0;
        }
      });
      return hasAnyData ? vals : null;
    })
    .filter(Boolean);

  if (validExams.length < 2)
    return (
      <div className="w-full h-full min-h-[250px] flex items-center justify-center text-sm text-slate-400 font-bold bg-slate-50 rounded-2xl border-2 border-dashed border-slate-300">
        需兩次以上成績才能繪製整合趨勢圖
      </div>
    );

  const width = 1000,
    height = 320;
  const px = 60,
    pt = 30,
    pb = 60;
  const getX = (i) => px + (i * (width - px * 2)) / (validExams.length - 1);
  const getY = (val) => height - pb - ((val || 0) / 100) * (height - pt - pb);

  const renderShape = (shape, x, y, color) => {
    const sz = 6;
    if (shape === 'triangle')
      return (
        <polygon
          points={`${x},${y - sz - 2} ${x + sz + 2},${y + sz + 1} ${
            x - sz - 2
          },${y + sz + 1}`}
          fill={color}
        />
      );
    if (shape === 'square')
      return (
        <rect
          x={x - sz}
          y={y - sz}
          width={sz * 2}
          height={sz * 2}
          fill={color}
        />
      );
    if (shape === 'diamond')
      return (
        <polygon
          points={`${x},${y - sz - 2} ${x + sz + 2},${y} ${x},${y + sz + 2} ${
            x - sz - 2
          },${y}`}
          fill={color}
        />
      );
    if (shape === 'circle')
      return <circle cx={x} cy={y} r={sz + 1} fill={color} />;
    if (shape === 'cross')
      return (
        <g stroke={color} strokeWidth="3">
          <line x1={x - sz} y1={y - sz} x2={x + sz} y2={y + sz} />
          <line x1={x - sz} y1={y + sz} x2={x + sz} y2={y - sz} />
        </g>
      );
    if (shape === 'star')
      return (
        <g stroke={color} strokeWidth="3">
          <line x1={x} y1={y - sz - 2} x2={x} y2={y + sz + 2} />
          <line x1={x - sz - 2} y1={y} x2={x + sz + 2} y2={y} />
        </g>
      );
  };

  return (
    <div className="flex flex-col items-center w-full h-full overflow-hidden">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        className="w-full h-full overflow-visible font-sans max-h-[300px]"
      >
        {[0, 20, 40, 60, 80, 100].map((v) => (
          <g key={v}>
            <line
              x1={px}
              y1={getY(v)}
              x2={width - px}
              y2={getY(v)}
              stroke="#e2e8f0"
              strokeDasharray="4,4"
              strokeWidth="1.5"
            />
            <text
              x={px - 15}
              y={getY(v)}
              textAnchor="end"
              dominantBaseline="middle"
              className="text-[14px] font-black fill-slate-400"
            >
              {v}
            </text>
            <text
              x={width - px + 15}
              y={getY(v)}
              textAnchor="start"
              dominantBaseline="middle"
              className="text-[14px] font-black fill-orange-400"
            >
              {v * 5}
            </text>
          </g>
        ))}
        <text
          x={px - 15}
          y={pt - 15}
          textAnchor="end"
          className="text-[15px] font-black fill-slate-600"
        >
          各科
        </text>
        <text
          x={width - px + 15}
          y={pt - 15}
          textAnchor="start"
          className="text-[15px] font-black fill-orange-600"
        >
          總分
        </text>

        {metrics.map((m) => {
          const pts = validExams
            .map(
              (e, i) =>
                `${getX(i)},${getY(
                  m.key === 'total' ? e.total_scaled : e[m.key]
                )}`
            )
            .join(' ');
          return (
            <g key={m.key}>
              <polyline
                points={pts}
                fill="none"
                stroke={m.color}
                strokeWidth={m.key === 'total' ? 4 : 2}
                opacity={m.key === 'total' ? 1 : 0.7}
              />
              {validExams.map((e, i) => (
                <g key={`${m.key}-${i}`}>
                  {renderShape(
                    m.shape,
                    getX(i),
                    getY(m.key === 'total' ? e.total_scaled : e[m.key]),
                    m.color
                  )}
                  {m.key === 'total' && (
                    <text
                      x={getX(i)}
                      y={getY(e.total_scaled) - 14}
                      textAnchor="middle"
                      className="text-[16px] font-black fill-orange-600 drop-shadow-sm bg-white px-1"
                    >
                      {e.total}
                    </text>
                  )}
                </g>
              ))}
            </g>
          );
        })}
        {validExams.map((e, i) => (
          <text
            key={i}
            x={getX(i)}
            y={height - 20}
            textAnchor="end"
            transform={`rotate(-20 ${getX(i)} ${height - 20})`}
            className="text-[14px] font-black fill-slate-700 tracking-widest"
          >
            {e.name}
          </text>
        ))}
      </svg>

      <div className="flex flex-wrap justify-center gap-6 mt-3 bg-slate-100 px-8 py-2.5 rounded-full border-2 border-slate-200 shadow-sm shrink-0">
        {metrics.map((m) => (
          <div
            key={m.key}
            className="flex items-center text-[15px] font-black text-slate-700"
          >
            <svg width="20" height="20" className="mr-2 overflow-visible">
              {renderShape(m.shape, 10, 10, m.color)}
            </svg>
            {m.name}
          </div>
        ))}
      </div>
    </div>
  );
};

const Td = ({ children, className = '', rowSpan, colSpan, style }) => (
  <td
    rowSpan={rowSpan}
    colSpan={colSpan}
    style={style}
    className={`border-[2px] border-blue-900 ${className}`}
  >
    {children}
  </td>
);

export default function App() {
  const [isEntered, setIsEntered] = useState(false);
  const [activeTab, setActiveTab] = useState('scoreDashboard');
  const [dialog, setDialog] = useState({
    isOpen: false,
    message: '',
    type: 'alert',
    onConfirm: null,
    inputPlaceholder: '',
  });
  const [dialogInput, setDialogInput] = useState('');
  const [user, setUser] = useState(null);
  const [saveStatus, setSaveStatus] = useState('');

  const [semesters, setSemesters] = useState(initialSemesters);
  const [classes, setClasses] = useState(initialClasses);
  const [currentSemester, setCurrentSemester] = useState('七年級全學年(推薦)');
  const [currentClass, setCurrentClass] = useState('703班');
  const [newSemesterInput, setNewSemesterInput] = useState('');
  const [newClassInput, setNewClassInput] = useState('');

  const [mockStudents, setMockStudents] = useState(initialMockStudents);
  const [batchInput, setBatchInput] = useState('');

  const [exams, setExams] = useState(initialExams);
  const [scoresDB, setScoresDB] = useState(initialScoresDB);
  const [currentExamId, setCurrentExamId] = useState('exam-2');
  const [compareExamId, setCompareExamId] = useState('');
  const [showBatchScoreModal, setShowBatchScoreModal] = useState(false);
  const [batchScoreInput, setBatchScoreInput] = useState('');

  const [printMode, setPrintMode] = useState('single');
  const [layoutPrintType, setLayoutPrintType] = useState('all');
  const [selectedStudent, setSelectedStudent] = useState(33);

  const [teacherName, setTeacherName] = useState('王大明');
  const [printDate, setPrintDate] = useState(
    new Date().toLocaleDateString('zh-TW')
  );
  const [teacherNotes, setTeacherNotes] = useState(
    '1. 本次考好/進步的科目：____________________，考前做了哪些準備？____________________\n' +
      '2. 本次考差的科目：____________________，不理想的原因與改進策略？____________________\n' +
      '※ 導師的話：讀書沒有捷徑，勇敢面對不會的地方，每天比昨天進步一點點就好！'
  );

  const [gridConfig, setGridConfig] = useState({ rows: 6, cols: 5 });
  const [seats, setSeats] = useState(Array(30).fill(null));
  const [disabledSeats, setDisabledSeats] = useState([]);
  const [savedSeatings, setSavedSeatings] = useState([]);
  const [newSeatingName, setNewSeatingName] = useState('');

  // 🎯 核心指派狀態 (選取學生的座號 Number)
  const [selectedAssigneeId, setSelectedAssigneeId] = useState(null);
  const [selectedActionSeat, setSelectedActionSeat] = useState(null);
  const [selectedUnassignedId, setSelectedUnassignedId] = useState(null);

  const initialRoles = [
    { id: 'c1', type: '幹部', name: '班長', assignees: [] },
    { id: 'c2', type: '幹部', name: '副班長', assignees: [] },
    { id: 'c3', type: '幹部', name: '正學藝股長', assignees: [] },
    { id: 'c4', type: '幹部', name: '副學藝股長', assignees: [] },
    { id: 'c5', type: '幹部', name: '正風紀股長', assignees: [] },
    { id: 'c6', type: '幹部', name: '副風紀股長', assignees: [] },
    { id: 'c7', type: '幹部', name: '正衛生股長', assignees: [] },
    { id: 'c8', type: '幹部', name: '副衛生股長', assignees: [] },
    { id: 'c9', type: '幹部', name: '正事務股長', assignees: [] },
    { id: 'c10', type: '幹部', name: '副事務股長', assignees: [] },
    { id: 'c11', type: '幹部', name: '正體育股長', assignees: [] },
    { id: 'c12', type: '幹部', name: '副體育股長', assignees: [] },
    { id: 'c13', type: '幹部', name: '正健康股長', assignees: [] },
    { id: 'c14', type: '幹部', name: '副健康股長', assignees: [] },
    { id: 'c15', type: '幹部', name: '環保股長', assignees: [] },
    { id: 'c16', type: '幹部', name: '圖書股長', assignees: [] },
    { id: 'c17', type: '幹部', name: '輔導股長', assignees: [] },
    { id: 'c18', type: '幹部', name: '資訊股長', assignees: [] },
    { id: 't1', type: '小老師', name: '國文小老師', assignees: [] },
    { id: 't2', type: '小老師', name: '英文小老師', assignees: [] },
    { id: 't3', type: '小老師', name: '數學小老師', assignees: [] },
    { id: 't4', type: '小老師', name: '數學小老師', assignees: [] },
    { id: 't5', type: '小老師', name: '地理小老師', assignees: [] },
    { id: 't6', type: '小老師', name: '地理小老師', assignees: [] },
    { id: 't7', type: '小老師', name: '生物小老師', assignees: [] },
    { id: 't8', type: '小老師', name: '生物小老師', assignees: [] },
    { id: 't9', type: '小老師', name: '歷史小老師', assignees: [] },
    { id: 't10', type: '小老師', name: '歷史小老師', assignees: [] },
    { id: 't11', type: '小老師', name: '公民小老師', assignees: [] },
    { id: 't12', type: '小老師', name: '公民小老師', assignees: [] },
    { id: 't13', type: '小老師', name: '視藝小老師', assignees: [] },
    { id: 't14', type: '小老師', name: '表藝小老師', assignees: [] },
    { id: 't15', type: '小老師', name: '生科小老師', assignees: [] },
    { id: 't16', type: '小老師', name: '家政小老師', assignees: [] },
    { id: 't17', type: '小老師', name: '音樂小老師', assignees: [] },
    { id: 't18', type: '小老師', name: '童軍小老師', assignees: [] },
  ];
  const initialSweeps = [
    { id: 's1', type: '內掃', name: '黑板/講台', assignees: [] },
    { id: 's2', type: '內掃', name: '掃地/拖地', assignees: [] },
    { id: 's3', type: '內掃', name: '倒垃圾/資源回收', assignees: [] },
    { id: 's4', type: '外掃', name: '走廊/洗手台', assignees: [] },
    { id: 's5', type: '外掃', name: '樓梯/外庭', assignees: [] },
    { id: 's6', type: '外掃', name: '廁所', assignees: [] },
  ];
  const [roles, setRoles] = useState(initialRoles);
  const [sweeps, setSweeps] = useState(initialSweeps);
  const [roleHistory, setRoleHistory] = useState({});

  // 彈出視窗輔助工具 (完全取代容易崩潰的 alert/prompt)
  const showAlert = (msg) =>
    setDialog({ isOpen: true, type: 'alert', message: msg, onConfirm: null });
  const showConfirm = (msg, onConfirm) =>
    setDialog({ isOpen: true, type: 'confirm', message: msg, onConfirm });
  const showPrompt = (msg, defaultVal, onConfirm, placeholder = '') => {
    setDialogInput(defaultVal);
    setDialog({
      isOpen: true,
      type: 'prompt',
      message: msg,
      onConfirm,
      inputPlaceholder: placeholder,
    });
  };

  // 靜默初始化 Firebase
  useEffect(() => {
    const initAuth = async () => {
      try {
        await signInAnonymously(auth);
      } catch (err) {
        console.warn('Offline fallback', err);
      }
    };
    initAuth();
    const unsubscribe = onAuthStateChanged(auth, setUser);
    return () => unsubscribe();
  }, []);

  // 💡 【防彈級資料淨化器】保護 React 引擎免受毀損物件攻擊
  useEffect(() => {
    if (!isEntered) return;
    const docId = `${currentSemester}_${currentClass}`;
    const docRef = doc(
      db,
      'artifacts',
      APP_ID,
      'public',
      'data',
      'classData',
      docId
    );
    const globalRef = doc(
      db,
      'artifacts',
      APP_ID,
      'public',
      'data',
      'globalSettings',
      'meta'
    );

    const unsubGlobal = onSnapshot(globalRef, (snap) => {
      if (snap.exists()) {
        const d = snap.data();
        if (d.semesters)
          setSemesters((p) =>
            JSON.stringify(p) === JSON.stringify(d.semesters) ? p : d.semesters
          );
        if (d.classes)
          setClasses((p) =>
            JSON.stringify(p) === JSON.stringify(d.classes) ? p : d.classes
          );
        if (d.roleHistory)
          setRoleHistory((p) =>
            JSON.stringify(p) === JSON.stringify(d.roleHistory)
              ? p
              : d.roleHistory
          );
      }
    });

    const unsubDoc = onSnapshot(docRef, (docSnap) => {
      if (docSnap.exists()) {
        const d = docSnap.data();
        setMockStudents((p) =>
          JSON.stringify(p) === JSON.stringify(d.mockStudents)
            ? p
            : ensureArray(d.mockStudents)
        );
        setExams((p) =>
          JSON.stringify(p) === JSON.stringify(d.exams)
            ? p
            : ensureArray(d.exams)
        );
        setScoresDB((p) =>
          JSON.stringify(p) === JSON.stringify(d.scoresDB)
            ? p
            : d.scoresDB || {}
        );
        setSavedSeatings((p) =>
          JSON.stringify(p) === JSON.stringify(d.savedSeatings)
            ? p
            : ensureArray(d.savedSeatings)
        );
        setTeacherNotes((p) =>
          p === d.teacherNotes ? p : d.teacherNotes || ''
        );
        setTeacherName((p) => (p === d.teacherName ? p : d.teacherName || ''));
        setPrintDate((p) => (p === d.printDate ? p : d.printDate || ''));
        setCurrentExamId((p) =>
          p === d.currentExamId ? p : d.currentExamId || ''
        );

        // 強制陣列轉化與數字淨化，100% 杜絕 React 崩潰
        setRoles((p) => {
          const rawRoles = ensureArray(d.roles || d.cadres, initialRoles);
          const newRoles = rawRoles.map((r) => ({
            ...r,
            type: r.type || '幹部',
            assignees: ensureArray(r.assignees)
              .map(extractNumSafely)
              .filter((x) => x !== null),
          }));
          return JSON.stringify(p) === JSON.stringify(newRoles) ? p : newRoles;
        });
        setSweeps((p) => {
          const rawSweeps = ensureArray(d.sweeps, initialSweeps);
          const newSweeps = rawSweeps.map((s) => ({
            ...s,
            assignees: ensureArray(s.assignees)
              .map(extractNumSafely)
              .filter((x) => x !== null),
          }));
          return JSON.stringify(p) === JSON.stringify(newSweeps)
            ? p
            : newSweeps;
        });
        setSeats((p) => {
          const rawSeats = ensureArray(d.seats, Array(30).fill(null));
          const cleanSeats = rawSeats.map(extractNumSafely);
          return JSON.stringify(p) === JSON.stringify(cleanSeats)
            ? p
            : cleanSeats;
        });
        setGridConfig((p) =>
          JSON.stringify(p) === JSON.stringify(d.gridConfig)
            ? p
            : d.gridConfig || { rows: 6, cols: 5 }
        );
        setDisabledSeats((p) =>
          JSON.stringify(p) === JSON.stringify(d.disabledSeats)
            ? p
            : ensureArray(d.disabledSeats)
        );
      } else {
        setMockStudents([]);
        setExams([
          {
            id: `exam-${Date.now()}`,
            name: '第一次段考',
            customColName: '平時加分',
          },
        ]);
        setScoresDB({});
        setSavedSeatings([]);
        setRoles(initialRoles);
        setSweeps(initialSweeps);
        setSeats(Array(30).fill(null));
      }
    });

    return () => {
      unsubGlobal();
      unsubDoc();
    };
  }, [isEntered, currentSemester, currentClass]);

  const saveToCloud = async (isSilent = false) => {
    setSaveStatus('saving');
    try {
      const docId = `${currentSemester}_${currentClass}`;
      const safeSeats = Array.from({
        length: Math.max(seats.length, gridConfig.rows * gridConfig.cols),
      }).map((_, i) => extractNumSafely(seats[i]));
      await setDoc(
        doc(db, 'artifacts', APP_ID, 'public', 'data', 'classData', docId),
        {
          mockStudents,
          exams,
          scoresDB,
          savedSeatings,
          teacherNotes,
          teacherName,
          printDate,
          currentExamId,
          roles,
          sweeps,
          seats: safeSeats,
          gridConfig,
          disabledSeats,
        },
        { merge: true }
      );
      await setDoc(
        doc(
          db,
          'artifacts',
          APP_ID,
          'public',
          'data',
          'globalSettings',
          'meta'
        ),
        { semesters, classes, roleHistory },
        { merge: true }
      );
      setSaveStatus('saved');
      if (!isSilent) showAlert('✅ 資料已成功手動儲存至雲端！');
    } catch (e) {
      setSaveStatus('error');
      if (!isSilent) showAlert('⚠️ 雲端儲存失敗，請檢查網路連線。');
    }
  };

  useEffect(() => {
    if (!isEntered) return;
    const timer = setTimeout(() => {
      saveToCloud(true);
    }, 1500);
    return () => clearTimeout(timer);
  }, [
    mockStudents,
    exams,
    scoresDB,
    savedSeatings,
    teacherNotes,
    teacherName,
    printDate,
    currentExamId,
    roles,
    sweeps,
    seats,
    gridConfig,
    disabledSeats,
    roleHistory,
    semesters,
    classes,
  ]);

  const safeCurrentExamId = exams.find((e) => e.id === currentExamId)
    ? currentExamId
    : exams[0]?.id || '';

  const { currentData, previousData, stats } = useMemo(() => {
    const currentIdx = exams.findIndex((e) => e.id === safeCurrentExamId);
    let prevExamId = compareExamId
      ? compareExamId
      : currentIdx > 0
      ? exams[currentIdx - 1].id
      : null;

    const curr = calculateDerivedScores(
      scoresDB[safeCurrentExamId],
      mockStudents
    );
    const prev = prevExamId
      ? calculateDerivedScores(scoresDB[prevExamId], mockStudents)
      : null;
    const st = calculateClassStats(curr.list);

    curr.list.forEach((s) => {
      if (s.hasData && prev && prev.map[s.studentNumber]?.hasData) {
        s.progress = prev.map[s.studentNumber].rank - s.rank;
        s.prevTotal = prev.map[s.studentNumber].total;
        s.scoreDiff = s.total - s.prevTotal;
      } else {
        s.progress = 0;
        s.prevTotal = null;
        s.scoreDiff = 0;
      }
      s.rankings = {
        chi: curr.list.filter((o) => o.hasData && o.chi > s.chi).length + 1,
        eng: curr.list.filter((o) => o.hasData && o.eng > s.eng).length + 1,
        math: curr.list.filter((o) => o.hasData && o.math > s.math).length + 1,
        sci: curr.list.filter((o) => o.hasData && o.sci > s.sci).length + 1,
        soc: curr.list.filter((o) => o.hasData && o.soc > s.soc).length + 1,
        comp:
          s.comp !== null
            ? curr.list.filter((o) => o.comp !== null && o.comp > s.comp)
                .length + 1
            : '-',
      };
    });
    return { currentData: curr, previousData: prev, stats: st };
  }, [scoresDB, safeCurrentExamId, exams, mockStudents, compareExamId]);

  const handleKeyDown = (e, rIdx, colKey) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const next = document.querySelector(
        `input[data-col="${colKey}"][data-row="${rIdx + 1}"]`
      );
      if (next) {
        next.focus();
        next.select();
      }
    }
  };

  const handleScoreChange = (studentNumber, field, value) => {
    setScoresDB((prev) => {
      const newDB = JSON.parse(JSON.stringify(prev));
      if (!newDB[safeCurrentExamId]) newDB[safeCurrentExamId] = {};
      if (!newDB[safeCurrentExamId][studentNumber])
        newDB[safeCurrentExamId][studentNumber] = {};
      newDB[safeCurrentExamId][studentNumber][field] =
        value === '' ? '' : Number(value);
      return newDB;
    });
  };

  const executeBatchScoreImport = () => {
    if (!batchScoreInput.trim()) return;
    let count = 0;
    setScoresDB((prev) => {
      const newDB = JSON.parse(JSON.stringify(prev));
      if (!newDB[safeCurrentExamId]) newDB[safeCurrentExamId] = {};

      batchScoreInput
        .trim()
        .split('\n')
        .forEach((line) => {
          const p = line.trim().split(/\s+/);
          if (p.length >= 2 && !isNaN(parseInt(p[0]))) {
            const num = parseInt(p[0]);
            if (!newDB[safeCurrentExamId][num])
              newDB[safeCurrentExamId][num] = {};

            const pv = (val) =>
              val !== undefined && val !== '-' ? Number(val) : '';
            [
              'chi_choice',
              'chi_written',
              'eng_choice',
              'eng_written',
              'math',
              'sci',
              'soc',
              'comp',
              'custom1',
              'school_rank',
              'pr',
            ].forEach((k, i) => {
              if (p[i + 1]) newDB[safeCurrentExamId][num][k] = pv(p[i + 1]);
            });
            count++;
          }
        });
      return newDB;
    });
    setShowBatchScoreModal(false);
    setBatchScoreInput('');
    showAlert(`✅ 成功匯入 ${count} 筆成績資料！`);
  };

  const exportToCSV = () => {
    const currentExam = exams.find((e) => e.id === safeCurrentExamId);
    let csv = 'data:text/csv;charset=utf-8,\uFEFF';
    csv += `座號,姓名,國文(選),國文(手),英文(選),英文(手),數學,自然,社會,作文,${
      currentExam?.customColName || '自訂'
    },總分,平均,班排,校排,PR值\n`;
    currentData.list.forEach((s) => {
      const r = s.raw;
      csv +=
        [
          s.studentNumber,
          s.studentName,
          r.chi_choice ?? '',
          r.chi_written ?? '',
          r.eng_choice ?? '',
          r.eng_written ?? '',
          r.math ?? '',
          r.sci ?? '',
          r.soc ?? '',
          r.comp ?? '',
          r.custom1 ?? '',
          s.hasData ? s.total : '',
          s.hasData ? s.avg : '',
          s.hasData ? s.rank : '',
          r.school_rank ?? '',
          r.pr ?? '',
        ].join(',') + '\n';
    });
    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csv));
    link.setAttribute(
      'download',
      `${currentClass}_${currentExam?.name}_成績表.csv`
    );
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleAddSemester = () => {
    if (newSemesterInput && !semesters.includes(newSemesterInput)) {
      setSemesters([...semesters, newSemesterInput]);
      setCurrentSemester(newSemesterInput);
      setNewSemesterInput('');
    }
  };
  const handleEditSemester = (oldSem) => {
    showPrompt(
      '重新命名學期名稱:\n(注意：名稱變更後形同建立新資料夾，若需找回舊資料請將名稱改回原狀)',
      oldSem,
      (newSem) => {
        if (newSem && newSem.trim() !== '' && newSem !== oldSem) {
          setSemesters((prev) => prev.map((s) => (s === oldSem ? newSem : s)));
          if (currentSemester === oldSem) setCurrentSemester(newSem);
        }
      }
    );
  };
  const handleDeleteSemester = (sem) => {
    if (semesters.length <= 1) return showAlert('至少需保留一個學期選項！');
    showConfirm(
      `確定要從選單移除「${sem}」嗎？\n(移除選單不會刪除雲端檔案)`,
      () => {
        setSemesters((prev) => prev.filter((s) => s !== sem));
        if (currentSemester === sem)
          setCurrentSemester(semesters.find((s) => s !== sem));
      }
    );
  };

  const handleAddClass = () => {
    if (newClassInput && !classes.includes(newClassInput)) {
      setClasses([...classes, newClassInput]);
      setCurrentClass(newClassInput);
      setNewClassInput('');
    }
  };
  const handleEditClass = (oldCls) => {
    showPrompt(
      '重新命名班級名稱:\n(注意：名稱變更後形同建立新資料夾，若需找回舊資料請將名稱改回原狀)',
      oldCls,
      (newCls) => {
        if (newCls && newCls.trim() !== '' && newCls !== oldCls) {
          setClasses((prev) => prev.map((c) => (c === oldCls ? newCls : c)));
          if (currentClass === oldCls) setCurrentClass(newCls);
        }
      }
    );
  };
  const handleDeleteClass = (cls) => {
    if (classes.length <= 1) return showAlert('至少需保留一個班級選項！');
    showConfirm(
      `確定要從選單移除「${cls}」嗎？\n(移除選單不會刪除雲端檔案)`,
      () => {
        setClasses((prev) => prev.filter((c) => c !== cls));
        if (currentClass === cls)
          setCurrentClass(classes.find((c) => c !== cls));
      }
    );
  };

  // 🎯 座位表點擊邏輯
  const handleSeatClick = (i) => {
    const currentSeats = [...seats];
    const targetStuNum = selectedUnassignedId
      ? extractNumSafely(selectedUnassignedId)
      : null;

    if (targetStuNum !== null) {
      if (disabledSeats.includes(i)) return;
      currentSeats[i] = targetStuNum;
      setSeats(currentSeats);
      setSelectedUnassignedId(null);
      setSelectedActionSeat(null);
    } else if (selectedActionSeat !== null && selectedActionSeat !== i) {
      if (
        disabledSeats.includes(i) ||
        disabledSeats.includes(selectedActionSeat)
      )
        return;
      const temp = currentSeats[i];
      currentSeats[i] = currentSeats[selectedActionSeat];
      currentSeats[selectedActionSeat] = temp;
      setSeats(currentSeats);
      setSelectedActionSeat(null);
    } else {
      if (
        currentSeats[i] === null &&
        !disabledSeats.includes(i) &&
        selectedActionSeat !== i
      ) {
        showAlert(
          '👆 溫馨提示：請先在右側【尚未安排名單】選取一名學生，再來點擊這個空位讓他入座喔！'
        );
        return;
      }
      setSelectedActionSeat(selectedActionSeat === i ? null : i);
    }
  };

  const handleAssign = (type, targetId) => {
    if (!selectedAssigneeId) {
      showAlert(
        '👆 溫馨提示：請先在左側【人員指派區】點擊選取一名學生，再來點擊職位或掃地區域喔！'
      );
      return;
    }
    const stuNum = extractNumSafely(selectedAssigneeId);
    const stuName =
      mockStudents.find((s) => Number(s.number) === stuNum)?.name || '';

    if (type === 'cadre' || type === 'rep') {
      const cIdx = roles.findIndex((c) => c.id === targetId);
      const cadreName = roles[cIdx].name;
      if (
        roleHistory[stuNum] &&
        roleHistory[stuNum].some((r) => r.includes(cadreName))
      ) {
        showConfirm(
          `⚠️ 注意：${stuName} 以前當過【${cadreName}】囉！\n確定還要指派嗎？`,
          () => {
            setRoles((prev) =>
              prev.map((r) =>
                r.id === targetId
                  ? {
                      ...r,
                      assignees: r.assignees.includes(stuNum)
                        ? r.assignees
                        : [...r.assignees, stuNum],
                    }
                  : r
              )
            );
            setSelectedAssigneeId(null);
          }
        );
        return;
      }
      setRoles((prev) =>
        prev.map((r) =>
          r.id === targetId
            ? {
                ...r,
                assignees: r.assignees.includes(stuNum)
                  ? r.assignees
                  : [...r.assignees, stuNum],
              }
            : r
        )
      );
    } else {
      setSweeps((prev) =>
        prev.map((s) =>
          s.id === targetId
            ? {
                ...s,
                assignees: s.assignees.includes(stuNum)
                  ? s.assignees
                  : [...s.assignees, stuNum],
              }
            : s
        )
      );
    }
    setSelectedAssigneeId(null);
  };

  const handleRemoveAssignee = (type, targetId, stuNum) => {
    const num = extractNumSafely(stuNum);
    if (type === 'cadre' || type === 'rep') {
      setRoles((prev) =>
        prev.map((r) =>
          r.id === targetId
            ? { ...r, assignees: r.assignees.filter((n) => n !== num) }
            : r
        )
      );
    } else {
      setSweeps((prev) =>
        prev.map((s) =>
          s.id === targetId
            ? { ...s, assignees: s.assignees.filter((n) => n !== num) }
            : s
        )
      );
    }
  };

  const handleAddRole = (type) => {
    showPrompt(
      `請輸入新${
        type === 'cadre' ? '幹部' : type === 'rep' ? '小老師' : '掃地區域'
      }名稱:`,
      '',
      (name) => {
        if (name) {
          if (type === 'cadre')
            setRoles((prev) => [
              ...prev,
              { id: `c-${Date.now()}`, type: '幹部', name, assignees: [] },
            ]);
          else if (type === 'rep')
            setRoles((prev) => [
              ...prev,
              { id: `t-${Date.now()}`, type: '小老師', name, assignees: [] },
            ]);
          else {
            setTimeout(() => {
              showPrompt(
                '這是內掃還是外掃？(請輸入 內掃 或 外掃)',
                '內掃',
                (sType) => {
                  setSweeps((prev) => [
                    ...prev,
                    {
                      id: `s-${Date.now()}`,
                      type: sType || '內掃',
                      name,
                      assignees: [],
                    },
                  ]);
                }
              );
            }, 300);
          }
        }
      }
    );
  };

  const handleSaveHistory = () => {
    showConfirm(
      '確定要將「目前的幹部名單」存入歷史紀錄嗎？\n(可避免未來分配幹部時重複)',
      () => {
        const newHistory = JSON.parse(JSON.stringify(roleHistory));
        roles.forEach((c) => {
          c.assignees.forEach((stuNum) => {
            if (!newHistory[stuNum]) newHistory[stuNum] = [];
            const record = `${currentSemester}-${c.name}`;
            if (!newHistory[stuNum].includes(record))
              newHistory[stuNum].push(record);
          });
        });
        setRoleHistory(newHistory);
        showAlert(`✅ 已存入歷史暫存，系統會自動同步至雲端！`);
      }
    );
  };

  const CustomDialog = () => {
    if (!dialog.isOpen) return null;
    return (
      <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-[9999] no-print backdrop-blur-sm">
        <div className="bg-white p-6 rounded-3xl shadow-2xl max-w-sm w-full animate-fade-in border-4 border-sky-200">
          <h3 className="text-xl font-black mb-4 text-sky-800 border-b-2 border-sky-100 pb-2">
            {dialog.type === 'confirm'
              ? '請確認操作'
              : dialog.type === 'prompt'
              ? '請輸入內容'
              : '系統提示'}
          </h3>
          <p className="text-slate-700 mb-4 whitespace-pre-wrap font-bold leading-relaxed">
            {dialog.message}
          </p>

          {dialog.type === 'prompt' && (
            <input
              type="text"
              className="w-full border-2 border-sky-200 p-3 rounded-xl mb-4 outline-none focus:border-sky-500 font-bold text-sky-900 bg-sky-50"
              placeholder={dialog.inputPlaceholder || ''}
              value={dialogInput}
              onChange={(e) => setDialogInput(e.target.value)}
              autoFocus
            />
          )}

          <div className="flex justify-end space-x-3">
            {(dialog.type === 'confirm' || dialog.type === 'prompt') && (
              <button
                onClick={() => setDialog({ ...dialog, isOpen: false })}
                className="px-5 py-2.5 bg-slate-200 font-black rounded-xl hover:bg-slate-300 transition text-slate-700"
              >
                取消
              </button>
            )}
            <button
              onClick={() => {
                setDialog({ ...dialog, isOpen: false });
                if (dialog.type === 'prompt') {
                  if (dialog.onConfirm) dialog.onConfirm(dialogInput);
                } else {
                  if (dialog.onConfirm) dialog.onConfirm();
                }
              }}
              className="px-6 py-2.5 bg-gradient-to-r from-sky-500 to-blue-500 font-black text-white rounded-xl shadow-md hover:shadow-lg hover:scale-105 transition"
            >
              確定
            </button>
          </div>
        </div>
      </div>
    );
  };

  if (!isEntered) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-sky-400 via-blue-500 to-indigo-600 flex items-center justify-center font-sans">
        <CustomDialog />
        <div className="bg-white/95 backdrop-blur-md p-10 rounded-[2rem] shadow-2xl w-full max-w-md animate-fade-in text-center border border-white/50">
          <div className="flex justify-center mb-6">
            <div className="bg-gradient-to-tr from-amber-300 to-yellow-400 p-4 rounded-3xl shadow-lg transform rotate-3">
              <Sparkles className="w-10 h-10 text-white" />
            </div>
          </div>
          <h1 className="text-4xl font-black text-transparent bg-clip-text bg-gradient-to-r from-blue-700 to-indigo-700 mb-2 tracking-widest">
            導師的好幫手
          </h1>
          <p className="text-sky-600 font-bold text-sm mb-8">
            請先選擇您的班級，載入全域雲端資料庫
          </p>
          <div className="space-y-6 text-left">
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-2">
                學年度學期設定
              </label>
              <select
                className="w-full border-2 border-sky-200 rounded-xl p-3 bg-sky-50/50 font-bold text-blue-900 outline-none focus:border-blue-500 focus:bg-white transition shadow-inner"
                value={currentSemester}
                onChange={(e) => setCurrentSemester(e.target.value)}
              >
                {semesters.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <p className="text-xs text-rose-500 mt-2 font-bold">
                💡 系統已搭載資料淨化器，可完美自動修復受損資料！
              </p>
            </div>
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-2">
                請選擇您的班級
              </label>
              <select
                className="w-full border-2 border-sky-200 rounded-xl p-3 bg-sky-50/50 font-bold text-blue-900 outline-none focus:border-blue-500 focus:bg-white transition shadow-inner"
                value={currentClass}
                onChange={(e) => setCurrentClass(e.target.value)}
              >
                {classes.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <button
              onClick={() => setIsEntered(true)}
              className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 text-white py-4 rounded-xl font-black text-lg hover:from-blue-500 hover:to-indigo-500 shadow-xl shadow-blue-900/20 transform hover:-translate-y-1 transition flex justify-center items-center mt-4"
            >
              進入系統 <ArrowRight className="w-6 h-6 ml-2" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  const inputCols = [
    { k: 'chi_choice', l: '國文(選)', c: 'text-blue-700' },
    { k: 'chi_written', l: '國文(手)', c: 'text-blue-700' },
    { k: 'eng_choice', l: '英文(選)', c: 'text-emerald-700' },
    { k: 'eng_written', l: '英文(手)', c: 'text-emerald-700' },
    { k: 'math', l: '數學' },
    { k: 'sci', l: '自然' },
    { k: 'soc', l: '社會' },
    { k: 'comp', l: '作文', bg: 'bg-slate-100' },
    {
      k: 'custom1',
      l: exams.find((e) => e.id === safeCurrentExamId)?.customColName || '自訂',
      bg: 'bg-slate-100',
      cus: true,
    },
    { k: 'school_rank', l: '校排', bg: 'bg-slate-100' },
    { k: 'pr', l: 'PR值', bg: 'bg-slate-100' },
  ];

  return (
    <div className="min-h-screen bg-slate-50 font-sans print:bg-white">
      <CustomDialog />
      <style>{`
        @keyframes fadeIn { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
        .animate-fade-in { animation: fadeIn 0.3s ease-out forwards; }
        
        /* 🖨️ 絕對防跑版列印：100vw/100vh 視窗滿版鎖定 */
        @media print { 
          @page { size: A4 landscape; margin: 0 !important; } 
          body, html { margin: 0 !important; padding: 0 !important; background: white !important; width: 100vw !important; height: 100vh !important; -webkit-print-color-adjust: exact; color-adjust: exact; print-color-adjust: exact; }
          .no-print, .no-print * { display: none !important; }
          
          #root, main { display: block !important; margin: 0 !important; padding: 0 !important; width: 100vw !important; }
          
          .printable-report-area, .printable-dashboard-area { display: block !important; width: 100vw !important; margin: 0 !important; padding: 0 !important; background: white !important; } 
          
          .print-page { 
             width: 100vw !important;
             height: 100vh !important; 
             margin: 0 !important;
             padding: 4vh 4vw !important; /* 動態邊距，絕對適應 */
             page-break-after: always !important; 
             page-break-inside: avoid !important;
             box-sizing: border-box !important;
             border: none !important;
             overflow: hidden !important; 
             background: white !important;
             display: flex !important;
             flex-direction: column !important;
          }
          
          .print-hidden { display: none !important; }
        }
        
        .custom-scrollbar::-webkit-scrollbar { height: 8px; width: 8px; } 
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; } 
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 10px; } 
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #94a3b8; }
      `}</style>

      <nav className="bg-gradient-to-r from-sky-500 to-indigo-600 text-white shadow-xl no-print sticky top-0 z-50">
        <div className="max-w-[1400px] mx-auto px-4 flex items-center justify-between h-16">
          <div
            className="flex items-center space-x-3 cursor-pointer hover:opacity-80 transition"
            onClick={() => setIsEntered(false)}
          >
            <div className="bg-white/20 p-2 rounded-xl backdrop-blur-sm">
              <Sparkles className="w-5 h-5 text-yellow-300" />
            </div>
            <span className="font-black text-xl tracking-wider hidden md:block">
              導師的好幫手
            </span>
            <span className="bg-white/20 px-3 py-1 rounded-full text-sm font-bold shadow-inner backdrop-blur-sm">
              {currentSemester} {currentClass}
            </span>
          </div>
          <div className="flex space-x-2 overflow-x-auto custom-scrollbar pr-2 items-center py-2">
            {[
              { id: 'scoreDashboard', icon: Users, label: '成績總覽' },
              { id: 'scoreInput', icon: Edit, label: '✏️ 輸入成績' },
              {
                id: 'scorePrint',
                icon: Printer,
                label: '列印成績單',
                onClick: () => setPrintMode('single'),
              },
              { id: 'historyCompare', icon: LineChart, label: '📈 歷次分析' },
              { id: 'seating', icon: LayoutGrid, label: '座位安排' },
              { id: 'roles', icon: Briefcase, label: '幹部與掃地' },
              {
                id: 'classLayoutPrint',
                icon: FileText,
                label: '🖨️ 列印配置表',
                onClick: () => setLayoutPrintType('all'),
              },
              { id: 'settings', icon: Settings2, label: '班級設定' },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => {
                  setActiveTab(t.id);
                  if (t.onClick) t.onClick();
                }}
                className={`px-3 py-1.5 rounded-xl font-bold flex items-center text-sm whitespace-nowrap transition-all ${
                  activeTab === t.id
                    ? 'bg-white text-indigo-700 shadow-lg transform scale-105'
                    : 'hover:bg-white/20 text-blue-50'
                }`}
              >
                <t.icon className="w-4 h-4 md:mr-2" />
                <span className="hidden md:inline">{t.label}</span>
              </button>
            ))}
            <div className="border-l-2 border-white/20 mx-1 h-6"></div>
            <div className="flex items-center bg-white/10 rounded-xl px-3 py-1.5 shadow-inner">
              {saveStatus === 'saving' ? (
                <RefreshCw className="w-4 h-4 mr-2 animate-spin text-yellow-300" />
              ) : saveStatus === 'saved' ? (
                <Check className="w-4 h-4 mr-2 text-emerald-300" />
              ) : (
                <Cloud className="w-4 h-4 mr-2" />
              )}
              <span className="text-sm font-bold whitespace-nowrap">
                {saveStatus === 'saving'
                  ? '儲存中...'
                  : saveStatus === 'saved'
                  ? '已自動儲存'
                  : '資料同步中'}
              </span>
            </div>
          </div>
        </div>
      </nav>

      <main className="max-w-[1400px] mx-auto py-6">
        {/* ==========================================
            班級設定 View
        ========================================== */}
        {activeTab === 'settings' && (
          <div className="p-6 max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-8 animate-fade-in no-print">
            <div className="space-y-8">
              <div className="bg-white p-6 rounded-3xl shadow-sm border border-sky-100">
                <h3 className="font-black text-xl mb-4 text-sky-800 border-b-2 border-sky-50 pb-2">
                  學期選單管理
                </h3>
                <div className="flex space-x-2 mb-4">
                  <input
                    type="text"
                    placeholder="輸入新學期名稱"
                    className="flex-1 border-2 border-slate-200 p-2.5 rounded-xl text-sm outline-none focus:border-sky-400 focus:bg-sky-50 transition"
                    value={newSemesterInput}
                    onChange={(e) => setNewSemesterInput(e.target.value)}
                  />
                  <button
                    onClick={handleAddSemester}
                    className="bg-sky-100 px-4 rounded-xl font-bold text-sm text-sky-700 hover:bg-sky-200 transition"
                  >
                    新增
                  </button>
                </div>
                <div className="max-h-40 overflow-y-auto border-2 border-slate-100 rounded-xl custom-scrollbar">
                  {semesters.map((s) => (
                    <div
                      key={s}
                      className="flex justify-between items-center p-2.5 border-b border-slate-100 last:border-0 bg-slate-50 hover:bg-sky-50 transition"
                    >
                      <span
                        className={`text-sm ${
                          currentSemester === s
                            ? 'font-black text-sky-700'
                            : 'text-slate-600 font-bold'
                        }`}
                      >
                        {s} {currentSemester === s && '(目前)'}
                      </span>
                      <div className="flex space-x-1">
                        <button
                          onClick={() => handleEditSemester(s)}
                          className="p-1.5 text-slate-400 hover:text-sky-600 bg-white rounded-lg shadow-sm transition"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteSemester(s)}
                          className="p-1.5 text-slate-400 hover:text-rose-500 bg-white rounded-lg shadow-sm transition"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white p-6 rounded-3xl shadow-sm border border-sky-100">
                <h3 className="font-black text-xl mb-4 text-sky-800 border-b-2 border-sky-50 pb-2">
                  班級選單管理
                </h3>
                <div className="flex space-x-2 mb-4">
                  <input
                    type="text"
                    placeholder="輸入新班級名稱"
                    className="flex-1 border-2 border-slate-200 p-2.5 rounded-xl text-sm outline-none focus:border-sky-400 focus:bg-sky-50 transition"
                    value={newClassInput}
                    onChange={(e) => setNewClassInput(e.target.value)}
                  />
                  <button
                    onClick={handleAddClass}
                    className="bg-sky-100 px-4 rounded-xl font-bold text-sm text-sky-700 hover:bg-sky-200 transition"
                  >
                    新增
                  </button>
                </div>
                <div className="max-h-40 overflow-y-auto border-2 border-slate-100 rounded-xl custom-scrollbar">
                  {classes.map((c) => (
                    <div
                      key={c}
                      className="flex justify-between items-center p-2.5 border-b border-slate-100 last:border-0 bg-slate-50 hover:bg-sky-50 transition"
                    >
                      <span
                        className={`text-sm ${
                          currentClass === c
                            ? 'font-black text-sky-700'
                            : 'text-slate-600 font-bold'
                        }`}
                      >
                        {c} {currentClass === c && '(目前)'}
                      </span>
                      <div className="flex space-x-1">
                        <button
                          onClick={() => handleEditClass(c)}
                          className="p-1.5 text-slate-400 hover:text-sky-600 bg-white rounded-lg shadow-sm transition"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteClass(c)}
                          className="p-1.5 text-slate-400 hover:text-rose-500 bg-white rounded-lg shadow-sm transition"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white p-6 rounded-3xl shadow-sm border border-sky-100">
                <h3 className="font-black text-xl mb-4 text-sky-800 border-b-2 border-sky-50 pb-2 flex items-center">
                  <FileText className="w-5 h-5 mr-2" />
                  批次匯入名單
                </h3>
                <textarea
                  className="w-full border-2 border-slate-200 p-4 rounded-xl h-32 text-sm focus:border-sky-400 focus:bg-sky-50 transition outline-none font-medium"
                  placeholder="格式：座號 姓名 (以空白分隔)&#10;1 林美美&#10;21 彭裕翔"
                  value={batchInput}
                  onChange={(e) => setBatchInput(e.target.value)}
                />
                <button
                  onClick={() => {
                    const lines = batchInput
                      .split('\n')
                      .map((l) => {
                        const p = l.trim().split(/\s+/);
                        return p.length >= 2 && !isNaN(parseInt(p[0]))
                          ? {
                              id: Date.now() + Math.random(),
                              number: parseInt(p[0]),
                              name: p[1],
                              gender: parseInt(p[0]) <= 20 ? 'F' : 'M',
                            }
                          : null;
                      })
                      .filter(Boolean);
                    if (lines.length > 0)
                      showConfirm(
                        `解析到 ${lines.length} 筆資料，確認覆蓋目前 [${currentClass}] 名單？`,
                        () => {
                          setMockStudents(lines);
                          setBatchInput('');
                        }
                      );
                    else showAlert('格式錯誤，請確認每行都是：座號 姓名');
                  }}
                  className="mt-4 w-full bg-gradient-to-r from-emerald-400 to-teal-500 text-white py-3 rounded-xl font-black hover:from-emerald-500 hover:to-teal-600 transition shadow-md hover:shadow-lg hover:-translate-y-0.5"
                >
                  驗證並覆蓋名單
                </button>
              </div>
            </div>

            <div className="bg-white p-6 rounded-3xl shadow-sm border border-sky-100 h-full flex flex-col min-h-[600px]">
              <h3 className="font-black text-xl mb-4 text-sky-800 border-b-2 border-sky-50 pb-2 flex justify-between items-center">
                目前班級名單{' '}
                <span className="bg-sky-100 text-sky-800 text-xs px-3 py-1 rounded-full shadow-inner">
                  {mockStudents.length} 人
                </span>
              </h3>
              <div className="flex-1 overflow-y-auto border-2 border-slate-100 rounded-2xl custom-scrollbar">
                <table className="w-full text-center text-sm">
                  <thead className="bg-slate-100 sticky top-0 shadow-sm font-black text-slate-600">
                    <tr>
                      <th className="p-3 border-b border-slate-200">座號</th>
                      <th className="p-3 border-b border-slate-200">姓名</th>
                      <th className="p-3 border-b border-slate-200">性別</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-bold">
                    {[...mockStudents]
                      .sort((a, b) => a.number - b.number)
                      .map((s) => (
                        <tr
                          key={s.id}
                          className="hover:bg-sky-50 transition-colors"
                        >
                          <td className="p-3 text-slate-700">{s.number}</td>
                          <td className="p-3 text-slate-900">{s.name}</td>
                          <td className="p-3">
                            {s.gender === 'M' ? '男' : '女'}
                          </td>
                        </tr>
                      ))}
                    {mockStudents.length === 0 && (
                      <tr>
                        <td colSpan="3" className="p-8 text-slate-400">
                          目前沒有學生名單
                          <br />
                          請使用左側批次匯入功能
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ==========================================
            成績輸入 View
        ========================================== */}
        {activeTab === 'scoreInput' && (
          <div className="p-6 animate-fade-in no-print">
            {showBatchScoreModal && (
              <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-[9999] p-4 backdrop-blur-sm">
                <div className="bg-white p-8 rounded-3xl shadow-2xl w-full max-w-2xl animate-fade-in border-4 border-sky-200">
                  <h3 className="font-black text-2xl mb-2 text-sky-800 border-b-2 border-sky-50 pb-2">
                    批次匯入「
                    {exams.find((e) => e.id === safeCurrentExamId)?.name}」成績
                  </h3>
                  <p className="text-sm bg-sky-50 p-4 mb-4 rounded-xl text-sky-800 leading-relaxed font-bold border border-sky-100">
                    格式：座號 國選 國手 英選 英手 數學 自然 社會 作文 自訂 校排
                    PR <br />
                    (以空白或 Tab 鍵分隔，沒有資料的欄位請補「-」)
                  </p>
                  <textarea
                    className="w-full border-2 border-slate-200 p-4 h-64 text-sm focus:border-sky-400 focus:bg-sky-50 transition outline-none rounded-xl font-mono"
                    value={batchScoreInput}
                    onChange={(e) => setBatchScoreInput(e.target.value)}
                    placeholder="33 53 28 61 26 32 54 64 6 85 120 75"
                  />
                  <div className="flex justify-end mt-6 space-x-3">
                    <button
                      onClick={() => setShowBatchScoreModal(false)}
                      className="px-5 py-2.5 bg-slate-200 rounded-xl hover:bg-slate-300 font-bold transition text-slate-700"
                    >
                      取消
                    </button>
                    <button
                      onClick={executeBatchScoreImport}
                      className="px-6 py-2.5 bg-gradient-to-r from-blue-500 to-indigo-500 text-white rounded-xl font-black shadow-md hover:shadow-lg hover:scale-105 transition"
                    >
                      確認匯入
                    </button>
                  </div>
                </div>
              </div>
            )}
            <div className="flex justify-between items-center mb-6">
              <div className="flex items-center space-x-3">
                <div className="bg-white border-2 border-sky-200 rounded-xl shadow-sm flex items-center overflow-hidden">
                  <select
                    className="p-2.5 pl-4 font-black text-sky-900 bg-transparent border-none outline-none cursor-pointer"
                    value={safeCurrentExamId}
                    onChange={(e) => setCurrentExamId(e.target.value)}
                  >
                    {exams.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name}
                      </option>
                    ))}
                  </select>
                  <div className="border-l-2 border-sky-100 flex bg-sky-50">
                    <button
                      onClick={() => {
                        showPrompt(
                          '編輯段考名稱:',
                          exams.find((e) => e.id === safeCurrentExamId)?.name ||
                            '',
                          (n) => {
                            if (n)
                              setExams(
                                exams.map((e) =>
                                  e.id === safeCurrentExamId
                                    ? { ...e, name: n }
                                    : e
                                )
                              );
                          }
                        );
                      }}
                      className="p-3 text-sky-600 hover:text-blue-700 hover:bg-blue-100 transition"
                      title="編輯名稱"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => {
                        if (exams.length <= 1)
                          return showAlert('至少保留一個段考！');
                        showConfirm('確定刪除此段考及所有相關成績？', () => {
                          const nx = exams.filter(
                            (e) => e.id !== safeCurrentExamId
                          );
                          setExams(nx);
                          setScoresDB((prev) => {
                            const ndb = JSON.parse(JSON.stringify(prev));
                            delete ndb[safeCurrentExamId];
                            return ndb;
                          });
                          setCurrentExamId(nx[0].id);
                        });
                      }}
                      className="p-3 text-sky-600 hover:text-rose-600 hover:bg-rose-100 transition"
                      title="刪除段考"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <button
                  onClick={() => {
                    showPrompt('輸入新段考名稱:', '', (n) => {
                      if (n) {
                        const id = `exam-${Date.now()}`;
                        setExams([...exams, { id, name: n }]);
                        setScoresDB({ ...scoresDB, [id]: {} });
                        setCurrentExamId(id);
                      }
                    });
                  }}
                  className="bg-sky-100 text-sky-800 px-4 py-2.5 rounded-xl font-black text-sm shadow-sm hover:bg-sky-200 transition flex items-center hover:-translate-y-0.5"
                >
                  <Plus className="w-4 h-4 mr-1" /> 新增段考
                </button>
              </div>
              <button
                onClick={() => setShowBatchScoreModal(true)}
                className="bg-indigo-50 border-2 border-indigo-100 text-indigo-700 px-5 py-2.5 rounded-xl font-black text-sm shadow-sm hover:bg-indigo-100 transition flex items-center hover:-translate-y-0.5"
              >
                <Upload className="w-4 h-4 mr-2" /> 批次匯入成績
              </button>
            </div>
            <div className="bg-white rounded-3xl shadow-lg border border-slate-200 overflow-x-auto custom-scrollbar">
              <table className="w-full text-center text-sm whitespace-nowrap border-collapse">
                <thead className="bg-gradient-to-r from-blue-700 to-indigo-800 text-white shadow-sm">
                  <tr>
                    <th className="p-4 sticky left-0 bg-blue-800 shadow-[2px_0_5px_rgba(0,0,0,0.2)] font-black tracking-wider border-r border-blue-700">
                      座號/姓名
                    </th>
                    {inputCols.map((c) => (
                      <th
                        key={c.k}
                        className="p-4 border-r border-blue-700/50 cursor-pointer hover:bg-blue-600 transition font-bold"
                        title={c.cus ? '點擊修改自訂欄位名稱' : ''}
                        onClick={
                          c.cus
                            ? () => {
                                showPrompt('請輸入自訂欄位名稱:', c.l, (n) => {
                                  if (n)
                                    setExams(
                                      exams.map((e) =>
                                        e.id === safeCurrentExamId
                                          ? { ...e, customColName: n }
                                          : e
                                      )
                                    );
                                });
                              }
                            : undefined
                        }
                      >
                        {c.cus ? '✏️ ' + c.l : c.l}
                      </th>
                    ))}
                    <th className="p-4 bg-gradient-to-b from-amber-500 to-orange-600 text-white font-black tracking-widest border-l border-amber-600">
                      五科總分
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {[...currentData.list]
                    .sort((a, b) => a.studentNumber - b.studentNumber)
                    .map((s, rIdx) => (
                      <tr
                        key={s.studentNumber}
                        className="border-b border-slate-100 hover:bg-sky-50 focus-within:bg-sky-100 transition-colors"
                      >
                        <td className="p-3 font-black sticky left-0 bg-slate-50 border-r border-slate-200 shadow-[2px_0_5px_rgba(0,0,0,0.03)] text-slate-800">
                          {s.studentNumber}{' '}
                          <span className="ml-2 text-slate-600 font-bold">
                            {s.studentName}
                          </span>
                        </td>
                        {inputCols.map((c) => (
                          <td
                            key={c.k}
                            className={`p-0 border-r border-slate-100 ${
                              c.bg || ''
                            }`}
                          >
                            <input
                              type="number"
                              data-row={rIdx}
                              data-col={c.k}
                              onKeyDown={(e) => handleKeyDown(e, rIdx, c.k)}
                              className={`w-full h-12 text-center bg-transparent border-none focus:ring-2 focus:ring-inset focus:ring-sky-500 font-bold outline-none ${
                                s.raw[c.k] ? 'text-slate-900' : 'text-slate-300'
                              }`}
                              value={s.raw[c.k] ?? ''}
                              onChange={(e) =>
                                handleScoreChange(
                                  s.studentNumber,
                                  c.k,
                                  e.target.value
                                )
                              }
                              placeholder="-"
                            />
                          </td>
                        ))}
                        <td className="p-3 bg-amber-50 font-black text-amber-700 text-base border-l border-amber-100">
                          {s.hasData ? s.total : '-'}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            <div className="mt-4 text-xs text-sky-700 font-bold flex items-center bg-sky-50 p-3 rounded-xl border border-sky-100 shadow-sm inline-flex">
              <Info className="w-5 h-5 mr-2 text-sky-500" /> 輸入完按{' '}
              <kbd className="mx-1.5 px-1.5 py-0.5 bg-white border border-sky-200 rounded shadow-sm font-mono text-sky-800">
                Enter
              </kbd>{' '}
              鍵會自動跳至下一位同學。灰色底色為不計分欄位。
            </div>
          </div>
        )}

        {/* ==========================================
            成績總覽 View
        ========================================== */}
        {activeTab === 'scoreDashboard' && (
          <div className="p-6 space-y-6 animate-fade-in">
            <div className="flex justify-between items-center mb-4 no-print bg-white p-5 rounded-2xl shadow-sm border border-sky-100">
              <div className="flex items-center space-x-6">
                <div className="flex flex-col">
                  <span className="text-[10px] text-sky-600 font-black mb-1 uppercase tracking-widest">
                    目前檢視成績
                  </span>
                  <select
                    className="border-2 border-sky-300 rounded-xl p-2 text-sm font-black text-blue-900 bg-sky-50 outline-none cursor-pointer hover:bg-sky-100 transition"
                    value={safeCurrentExamId}
                    onChange={(e) => setCurrentExamId(e.target.value)}
                  >
                    {exams.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="h-10 border-l-2 border-slate-200"></div>
                <div className="flex flex-col">
                  <span className="text-[10px] text-slate-500 font-black mb-1 uppercase tracking-widest">
                    進退步對照基準
                  </span>
                  <select
                    className="border-2 border-slate-200 rounded-xl p-2 text-sm font-bold text-slate-700 bg-slate-50 outline-none cursor-pointer hover:bg-slate-100 transition"
                    value={compareExamId}
                    onChange={(e) => setCompareExamId(e.target.value)}
                  >
                    <option value="">預設 (清單上一筆段考)</option>
                    {exams
                      .filter((e) => e.id !== safeCurrentExamId)
                      .map((e) => (
                        <option key={e.id} value={e.id}>
                          與「{e.name}」進行對照
                        </option>
                      ))}
                  </select>
                </div>
              </div>
              <div className="flex space-x-3">
                <button
                  onClick={exportToCSV}
                  className="bg-gradient-to-r from-emerald-500 to-teal-500 text-white px-5 py-2.5 rounded-xl shadow-md hover:shadow-lg font-black flex items-center transition transform hover:-translate-y-0.5"
                >
                  <Download className="w-4 h-4 mr-2" />
                  匯出 Excel
                </button>
                <button
                  onClick={() => window.print()}
                  className="bg-gradient-to-r from-indigo-500 to-blue-600 text-white px-5 py-2.5 rounded-xl shadow-md hover:shadow-lg font-black flex items-center transition transform hover:-translate-y-0.5"
                >
                  <Printer className="w-4 h-4 mr-2" />
                  列印總表
                </button>
              </div>
            </div>

            <div className="printable-dashboard-area">
              <div className="hidden print:block text-center text-3xl font-black mb-6 mt-4 border-b-[4px] border-blue-900 pb-3 text-blue-900 tracking-widest">
                {currentSemester} {currentClass}{' '}
                {exams.find((e) => e.id === safeCurrentExamId)?.name} 成績總表
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
                <div className="bg-white p-6 rounded-3xl shadow-sm border-t-[8px] border-emerald-400 print:shadow-none print:border print:border-slate-400">
                  <h3 className="text-xl font-black text-emerald-700 flex items-center mb-5">
                    <ArrowUp className="mr-2" /> 進步最多英雄榜 (班排提升)
                  </h3>
                  <ul className="space-y-3 max-h-[300px] overflow-y-auto custom-scrollbar pr-2 print:max-h-none">
                    {[...currentData.list]
                      .filter((s) => s.hasData && s.progress > 0)
                      .sort((a, b) => b.progress - a.progress)
                      .map((s) => (
                        <li
                          key={s.studentNumber}
                          className="flex justify-between items-center bg-emerald-50/50 p-3 rounded-xl print:bg-white print:border-b print:border-dashed print:rounded-none"
                        >
                          <span className="font-black text-lg text-slate-800">
                            {s.studentNumber}號 {s.studentName}
                          </span>
                          <div className="flex flex-col items-end">
                            <span className="text-emerald-700 font-black bg-white px-3 py-1 rounded-full text-sm border border-emerald-200 shadow-sm print:border-none print:shadow-none mb-1">
                              班排進步 {s.progress} 名
                            </span>
                            <span
                              className={`text-[12px] font-black ${
                                s.scoreDiff > 0
                                  ? 'text-emerald-600'
                                  : s.scoreDiff < 0
                                  ? 'text-rose-600'
                                  : 'text-slate-500'
                              }`}
                            >
                              總分: {s.total} (
                              {s.scoreDiff > 0
                                ? `+${s.scoreDiff}`
                                : s.scoreDiff}
                              )
                            </span>
                          </div>
                        </li>
                      ))}
                    {currentData.list.filter((s) => s.hasData && s.progress > 0)
                      .length === 0 && (
                      <p className="text-slate-400 text-sm font-bold">
                        尚無進步資料或未設定對照基準
                      </p>
                    )}
                  </ul>
                </div>
                <div className="bg-white p-6 rounded-3xl shadow-sm border-t-[8px] border-rose-400 print:shadow-none print:border print:border-slate-400">
                  <h3 className="text-xl font-black text-rose-700 flex items-center mb-5">
                    <ArrowDown className="mr-2" /> 需要關心排行榜 (班排退步)
                  </h3>
                  <ul className="space-y-3 max-h-[300px] overflow-y-auto custom-scrollbar pr-2 print:max-h-none">
                    {[...currentData.list]
                      .filter((s) => s.hasData && s.progress < 0)
                      .sort((a, b) => a.progress - b.progress)
                      .map((s) => (
                        <li
                          key={s.studentNumber}
                          className="flex justify-between items-center bg-rose-50/50 p-3 rounded-xl print:bg-white print:border-b print:border-dashed print:rounded-none"
                        >
                          <span className="font-black text-lg text-slate-800">
                            {s.studentNumber}號 {s.studentName}
                          </span>
                          <div className="flex flex-col items-end">
                            <span className="text-rose-700 font-black bg-white px-3 py-1 rounded-full text-sm border border-rose-200 shadow-sm print:border-none print:shadow-none mb-1">
                              班排退步 {Math.abs(s.progress)} 名
                            </span>
                            <span
                              className={`text-[12px] font-black ${
                                s.scoreDiff > 0
                                  ? 'text-emerald-600'
                                  : s.scoreDiff < 0
                                  ? 'text-rose-600'
                                  : 'text-slate-500'
                              }`}
                            >
                              總分: {s.total} (
                              {s.scoreDiff > 0
                                ? `+${s.scoreDiff}`
                                : s.scoreDiff}
                              )
                            </span>
                          </div>
                        </li>
                      ))}
                    {currentData.list.filter((s) => s.hasData && s.progress < 0)
                      .length === 0 && (
                      <p className="text-slate-400 text-sm font-bold">
                        尚無退步資料或未設定對照基準
                      </p>
                    )}
                  </ul>
                </div>
              </div>

              <div className="bg-white rounded-3xl shadow-sm border border-slate-200 overflow-hidden print:shadow-none print:border-[2px] print:border-blue-900 print:rounded-none">
                <div className="p-5 bg-slate-50 border-b border-slate-200 flex justify-between items-center print:bg-blue-50">
                  <span className="font-black text-slate-800 text-xl print:text-blue-900">
                    全班成績明細
                  </span>
                  <span className="text-sm font-black text-blue-800 bg-blue-100 px-5 py-2 rounded-full border border-blue-200 print:bg-transparent print:border-none">
                    五科班平均：{stats.avg.totalAvg} 分
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-center text-sm border-collapse">
                    <thead className="bg-slate-100 text-slate-700 font-black border-b-2 border-slate-200 print:bg-slate-200">
                      <tr>
                        <th className="p-4 border-b">座號</th>
                        <th className="p-4 border-b">姓名</th>
                        <th className="p-4 text-blue-800 border-b">五科總分</th>
                        <th className="p-4 border-b">平均</th>
                        <th className="p-4 border-b">班排</th>
                        <th className="p-4 text-indigo-700 border-b">
                          校排/PR
                        </th>
                        <th className="p-4 text-slate-500 border-b">
                          作文/自訂
                        </th>
                        <th className="p-4 border-b border-l border-slate-200">
                          與對照相比
                        </th>
                        <th className="p-4 no-print border-b">操作</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {currentData.list.map((s) => (
                        <tr
                          key={s.studentNumber}
                          className="hover:bg-sky-50 transition-colors print:border-b font-bold text-slate-700"
                        >
                          <td className="p-3">{s.studentNumber}</td>
                          <td className="p-3 text-slate-900">
                            {s.studentName}
                          </td>
                          <td className="p-3 font-black text-blue-700 text-lg bg-blue-50/50">
                            {s.hasData ? s.total : '-'}
                          </td>
                          <td className="p-3">{s.hasData ? s.avg : '-'}</td>
                          <td className="p-3 font-black text-slate-900">
                            {s.hasData ? s.rank : '-'}
                          </td>
                          <td className="p-3 text-indigo-800 bg-indigo-50/50 print:bg-transparent">
                            {v(s.school_rank)}{' '}
                            <span className="text-indigo-300">/</span> {v(s.pr)}
                          </td>
                          <td className="p-3 text-slate-500">
                            {v(s.comp)}{' '}
                            <span className="text-slate-300">/</span>{' '}
                            {v(s.custom1)}
                          </td>
                          <td className="p-3 border-l border-slate-200 bg-slate-50/50 print:bg-transparent">
                            {s.hasData && s.prevTotal !== null ? (
                              <div className="flex flex-col items-center justify-center leading-tight">
                                <div>
                                  {s.progress > 0 ? (
                                    <span className="inline-flex items-center px-2 py-0.5 rounded-lg text-emerald-700 font-black bg-emerald-100 border border-emerald-200">
                                      <ArrowUp className="w-3 h-3 mr-0.5" />{' '}
                                      班排 +{s.progress}
                                    </span>
                                  ) : s.progress < 0 ? (
                                    <span className="inline-flex items-center px-2 py-0.5 rounded-lg text-rose-700 font-black bg-rose-100 border border-rose-200">
                                      <ArrowDown className="w-3 h-3 mr-0.5" />{' '}
                                      班排 -{Math.abs(s.progress)}
                                    </span>
                                  ) : (
                                    <span className="text-slate-400 font-bold">
                                      -
                                    </span>
                                  )}
                                </div>
                                <div
                                  className={`text-[10px] mt-1 font-black ${
                                    s.scoreDiff > 0
                                      ? 'text-emerald-600'
                                      : s.scoreDiff < 0
                                      ? 'text-rose-600'
                                      : 'text-slate-400'
                                  }`}
                                >
                                  {s.scoreDiff > 0
                                    ? `總分 +${s.scoreDiff}`
                                    : s.scoreDiff < 0
                                    ? `總分 ${s.scoreDiff}`
                                    : '總分持平'}
                                </div>
                              </div>
                            ) : (
                              <span className="text-slate-300">-</span>
                            )}
                          </td>
                          <td className="p-3 no-print">
                            <button
                              onClick={() => {
                                setSelectedStudent(s.studentNumber);
                                setActiveTab('scorePrint');
                              }}
                              className="text-blue-600 hover:bg-blue-600 hover:text-white border border-blue-600 px-3 py-1.5 rounded-lg text-xs font-black transition-colors"
                            >
                              檢視單張
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==========================================
            歷次成績分析 View
        ========================================== */}
        {activeTab === 'historyCompare' &&
          (() => {
            let pts = [];
            if (mockStudents.length > 0) {
              if (printMode === 'single') {
                const targetStu =
                  mockStudents.find((s) => s.number === selectedStudent) ||
                  mockStudents[0];
                if (targetStu) pts = [targetStu];
              } else {
                pts = [...mockStudents].sort((a, b) => a.number - b.number);
              }
            }

            if (pts.length === 0)
              return (
                <div className="p-4 text-center mt-10 text-slate-500 font-bold no-print">
                  目前沒有學生資料。
                </div>
              );

            return (
              <div className="p-6 space-y-6 animate-fade-in no-print-bg">
                <div className="flex justify-between items-center mb-6 no-print">
                  <h2 className="text-3xl font-black text-indigo-900 flex items-center tracking-widest">
                    <LineChart className="mr-3 w-8 h-8 text-indigo-600" />{' '}
                    歷次成績趨勢分析
                  </h2>
                  <div className="flex items-center space-x-3">
                    <div className="flex border-2 border-indigo-200 rounded-xl overflow-hidden bg-white shadow-sm p-1">
                      <button
                        onClick={() => setPrintMode('single')}
                        className={`px-4 py-2 font-black text-sm rounded-lg transition-colors ${
                          printMode === 'single'
                            ? 'bg-indigo-100 text-indigo-900'
                            : 'text-slate-500 hover:bg-slate-50'
                        }`}
                      >
                        單張模式
                      </button>
                      <button
                        onClick={() => setPrintMode('all')}
                        className={`px-4 py-2 font-black text-sm rounded-lg transition-colors ${
                          printMode === 'all'
                            ? 'bg-indigo-100 text-indigo-900'
                            : 'text-slate-500 hover:bg-slate-50'
                        }`}
                      >
                        全班模式
                      </button>
                    </div>
                    <button
                      onClick={() => window.print()}
                      className="bg-gradient-to-r from-indigo-600 to-purple-600 text-white px-6 py-3 rounded-xl shadow-lg hover:shadow-xl font-black flex items-center transition transform hover:-translate-y-0.5"
                    >
                      <Printer className="w-5 h-5 mr-2" /> 列印單頁分析表
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-4 gap-8 no-print">
                  <div className="lg:col-span-1 space-y-8">
                    <div className="bg-white p-6 rounded-3xl shadow-sm border border-indigo-100">
                      <h3 className="font-black text-lg text-indigo-900 border-b-2 border-indigo-50 pb-3 mb-5">
                        選擇分析對象
                      </h3>
                      {printMode === 'single' ? (
                        <select
                          value={selectedStudent}
                          onChange={(e) =>
                            setSelectedStudent(Number(e.target.value))
                          }
                          className="w-full border-2 border-indigo-200 rounded-xl p-3 font-black text-indigo-900 outline-none focus:border-indigo-500 bg-indigo-50 cursor-pointer transition"
                        >
                          {[...mockStudents]
                            .sort((a, b) => a.number - b.number)
                            .map((s) => (
                              <option key={s.id} value={s.number}>
                                {s.number}號 {s.name}
                              </option>
                            ))}
                        </select>
                      ) : (
                        <div className="text-indigo-800 font-bold text-sm bg-indigo-50 p-4 rounded-xl border border-indigo-100">
                          目前為「全班列印模式」，往下捲動可預覽共{' '}
                          <strong className="text-xl mx-1 text-indigo-900">
                            {pts.length}
                          </strong>{' '}
                          張分析表。
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="lg:col-span-3 space-y-6 hidden lg:block">
                    <div className="bg-indigo-50 p-6 rounded-2xl border border-indigo-200 text-indigo-800 font-bold flex items-center shadow-sm">
                      <Info className="mr-3 w-6 h-6" />{' '}
                      預覽畫面與列印比例相同，可直接檢視單張滿版的列印內容。
                    </div>
                  </div>
                </div>

                {/* 實體列印區塊 (每位學生一頁) */}
                <div className="printable-report-area w-full flex flex-col items-center pt-4">
                  {pts.map((stu, idx) => (
                    <div
                      key={stu.id}
                      className={`print-page bg-white w-full max-w-[1050px] relative font-sans flex flex-col ${
                        idx !== pts.length - 1 ? 'mb-12' : ''
                      }`}
                    >
                      <h1 className="shrink-0 text-center text-3xl font-black bg-indigo-50 py-3 border-b-[5px] border-indigo-900 mb-6 tracking-widest text-indigo-900 rounded-t-xl mx-4 mt-2">
                        {currentSemester} {currentClass} 歷次成績分析表 -{' '}
                        {stu.number}號 {stu.name}
                      </h1>

                      <div className="flex flex-col gap-4 flex-1 overflow-hidden px-4">
                        {/* 整合型大圖表區塊 */}
                        <div className="bg-slate-50 py-4 px-6 border-[3px] border-slate-300 rounded-2xl flex flex-col items-center shadow-sm shrink-0 min-h-[300px]">
                          <h3 className="font-black text-xl text-blue-900 border-b-2 border-blue-900 pb-2 tracking-widest shrink-0 mb-4">
                            🏆 歷次總分與各科整合趨勢
                          </h3>
                          <div className="flex-1 w-full h-full flex items-center justify-center relative">
                            <MultiTrendChart
                              studentNumber={stu.number}
                              exams={exams}
                              scoresDB={scoresDB}
                            />
                          </div>
                        </div>

                        {/* 底下明細表 */}
                        <div className="border-t-[4px] border-indigo-900 pt-3 flex-1 flex flex-col overflow-hidden">
                          <h3 className="font-black text-lg text-slate-800 mb-2 tracking-widest shrink-0">
                            📋 歷次成績明細表
                          </h3>
                          <div className="w-full overflow-hidden">
                            <table className="w-full text-center text-sm border-collapse border-[3px] border-slate-400">
                              <thead className="bg-indigo-50 border-b-[3px] border-indigo-900">
                                <tr>
                                  <th className="p-2 border border-slate-400 font-black text-indigo-900 text-sm">
                                    考試名稱
                                  </th>
                                  <th className="p-2 border border-slate-400 font-black text-indigo-900 text-sm">
                                    國文
                                  </th>
                                  <th className="p-2 border border-slate-400 font-black text-indigo-900 text-sm">
                                    英文
                                  </th>
                                  <th className="p-2 border border-slate-400 font-black text-indigo-900 text-sm">
                                    數學
                                  </th>
                                  <th className="p-2 border border-slate-400 font-black text-indigo-900 text-sm">
                                    自然
                                  </th>
                                  <th className="p-2 border border-slate-400 font-black text-indigo-900 text-sm">
                                    社會
                                  </th>
                                  <th className="p-2 border border-slate-400 font-black text-slate-500 text-sm">
                                    作文
                                  </th>
                                  <th className="p-2 font-black text-orange-700 bg-orange-100 border border-slate-400 text-base">
                                    總分
                                  </th>
                                  <th className="p-2 border border-slate-400 font-black text-indigo-900 text-sm">
                                    班排
                                  </th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-300 font-bold">
                                {exams.map((ex) => {
                                  const score = calculateDerivedScores(
                                    scoresDB[ex.id],
                                    mockStudents
                                  ).map[stu.number];
                                  if (!score?.hasData) return null;
                                  return (
                                    <tr
                                      key={ex.id}
                                      className="hover:bg-slate-50 transition-colors text-slate-700"
                                    >
                                      <td className="p-2 font-black text-slate-800 bg-slate-100 border border-slate-300 break-words whitespace-normal leading-tight text-sm">
                                        {ex.name}
                                      </td>
                                      <td className="p-2 border border-slate-300 text-sm">
                                        {score.chi}
                                      </td>
                                      <td className="p-2 border border-slate-300 text-sm">
                                        {score.eng}
                                      </td>
                                      <td className="p-2 border border-slate-300 text-sm">
                                        {score.math}
                                      </td>
                                      <td className="p-2 border border-slate-300 text-sm">
                                        {score.sci}
                                      </td>
                                      <td className="p-2 border border-slate-300 text-sm">
                                        {score.soc}
                                      </td>
                                      <td className="p-2 border border-slate-300 text-slate-400 text-sm">
                                        {score.comp || '-'}
                                      </td>
                                      <td className="p-2 font-black text-orange-600 text-xl bg-orange-50 border border-slate-300">
                                        {score.total}
                                      </td>
                                      <td className="p-2 font-black text-slate-900 border border-slate-300 text-lg">
                                        {score.rank}
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

        {/* ==========================================
            成績單列印 View
        ========================================== */}
        {activeTab === 'scorePrint' &&
          (() => {
            const cExam = exams.find((e) => e.id === safeCurrentExamId);
            const compareExamName = compareExamId
              ? exams.find((e) => e.id === compareExamId)?.name
              : exams.findIndex((e) => e.id === safeCurrentExamId) > 0
              ? exams[exams.findIndex((e) => e.id === safeCurrentExamId) - 1]
                  .name
              : '';

            let pts = [];
            if (mockStudents.length > 0) {
              if (printMode === 'single') {
                const targetStu =
                  mockStudents.find((s) => s.number === selectedStudent) ||
                  mockStudents[0];
                if (targetStu) pts = [targetStu];
              } else {
                pts = [...mockStudents].sort((a, b) => a.number - b.number);
              }
            }

            if (pts.length === 0)
              return (
                <div className="p-4 text-center mt-10 text-gray-500 no-print">
                  目前沒有學生資料，請先新增學生。
                </div>
              );

            const printCols = [
              { k: 'num', t: '座號', w: '4%' },
              { k: 'name', t: '姓名', w: '8%' },
              { k: 'chi_choice', t: '國文(選)', w: '5%' },
              { k: 'chi_written', t: '國文(手)', w: '5%' },
              { k: 'chi', t: '國文', w: '5%', bg: 'bg-blue-50' },
              { k: 'eng_choice', t: '英文(選)', w: '5%' },
              { k: 'eng_written', t: '英文(手)', w: '5%' },
              { k: 'eng', t: '英文', w: '5%', bg: 'bg-blue-50' },
              { k: 'math', t: '數學', w: '5%', bg: 'bg-blue-50' },
              { k: 'sci', t: '自然', w: '5%', bg: 'bg-blue-50' },
              { k: 'soc', t: '社會', w: '5%', bg: 'bg-blue-50' },
              { k: 'comp', t: '作文', w: '5%' },
            ];
            if (cExam?.customColName)
              printCols.push({ k: 'custom1', t: cExam.customColName, w: '5%' });
            printCols.push(
              { k: 'avg', t: '平均', w: '5%' },
              { k: 'total', t: '總分', w: '6%', bg: 'bg-amber-100' },
              { k: 'rank', t: '班排', w: '5%' },
              { k: 'school_rank', t: '校排', w: '5%' },
              { k: 'pr', t: 'PR', w: '4%' },
              { k: 'progress', t: '進步', w: '5%' }
            );

            const ext = (sData, stuNum, stuName, k, isPrev = false) => {
              if (k === 'num') return stuNum || '-';
              if (k === 'name') return stuName || '-';
              if (!sData) return '-';
              if (
                [
                  'chi_choice',
                  'chi_written',
                  'eng_choice',
                  'eng_written',
                ].includes(k)
              )
                return v(sData.raw?.[k]);
              if (k === 'progress')
                return !isPrev && sData.progress
                  ? sData.progress > 0
                    ? `+${sData.progress}`
                    : sData.progress
                  : '-';
              return v(sData.raw?.[k] !== undefined ? sData.raw[k] : sData[k]);
            };

            return (
              <div className="p-4 bg-slate-100 min-h-screen flex flex-col items-center pb-20 no-print-bg animate-fade-in">
                <div className="mb-6 w-full max-w-[1050px] bg-white p-6 rounded-3xl shadow-sm border border-blue-100 flex flex-col gap-4 no-print">
                  <div className="flex justify-between items-center">
                    <div className="flex items-center space-x-6">
                      <div className="flex flex-col">
                        <span className="text-[10px] text-blue-500 font-black mb-1 uppercase tracking-wider">
                          列印哪次段考：
                        </span>
                        <select
                          className="border-2 border-blue-200 rounded-xl p-2 text-sm font-black text-blue-900 bg-blue-50 outline-none cursor-pointer"
                          value={safeCurrentExamId}
                          onChange={(e) => setCurrentExamId(e.target.value)}
                        >
                          {exams.map((e) => (
                            <option key={e.id} value={e.id}>
                              {e.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="h-10 border-l-2 border-slate-200"></div>
                      <div className="flex flex-col">
                        <span className="text-[10px] text-blue-500 font-black mb-1 uppercase tracking-wider">
                          雷達圖/進步對照基準：
                        </span>
                        <select
                          className="border-2 border-slate-200 rounded-xl p-2 text-sm font-bold text-slate-700 bg-slate-50 outline-none cursor-pointer"
                          value={compareExamId}
                          onChange={(e) => setCompareExamId(e.target.value)}
                        >
                          <option value="">預設 (依清單上一筆段考)</option>
                          {exams
                            .filter((e) => e.id !== safeCurrentExamId)
                            .map((e) => (
                              <option key={`cmp-${e.id}`} value={e.id}>
                                {e.name}
                              </option>
                            ))}
                        </select>
                      </div>
                    </div>
                    <div className="flex items-center space-x-4 border-l-2 border-slate-100 pl-6">
                      <div className="flex border-2 border-blue-200 rounded-xl overflow-hidden bg-white shadow-sm p-1">
                        <button
                          onClick={() => setPrintMode('single')}
                          className={`px-5 py-2 font-black text-sm transition-colors rounded-lg ${
                            printMode === 'single'
                              ? 'bg-blue-100 text-blue-900'
                              : 'text-slate-500 hover:bg-slate-50'
                          }`}
                        >
                          單張
                        </button>
                        <button
                          onClick={() => setPrintMode('all')}
                          className={`px-5 py-2 font-black text-sm transition-colors rounded-lg ${
                            printMode === 'all'
                              ? 'bg-blue-100 text-blue-900'
                              : 'text-slate-500 hover:bg-slate-50'
                          }`}
                        >
                          全班
                        </button>
                      </div>
                      {printMode === 'single' ? (
                        <select
                          value={selectedStudent}
                          onChange={(e) =>
                            setSelectedStudent(Number(e.target.value))
                          }
                          className="p-2.5 rounded-xl border-2 bg-blue-50 text-blue-900 font-black border-blue-200 outline-none cursor-pointer"
                        >
                          {[...mockStudents]
                            .sort((a, b) => a.number - b.number)
                            .map((s) => (
                              <option key={s.id} value={s.number}>
                                {s.number}號 {s.name}
                              </option>
                            ))}
                        </select>
                      ) : (
                        <span className="text-blue-800 font-black px-4 whitespace-nowrap bg-blue-50 py-2.5 rounded-xl border-2 border-blue-200">
                          共 {pts.length} 張
                        </span>
                      )}
                      <button
                        onClick={() => window.print()}
                        className="bg-gradient-to-r from-blue-600 to-indigo-600 text-white px-8 py-3 rounded-xl shadow-lg hover:shadow-xl font-black flex items-center transition transform hover:-translate-y-0.5 whitespace-nowrap"
                      >
                        <Printer className="w-5 h-5 mr-2" /> 執行列印 (A4 橫式)
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center space-x-4 mt-2 border-t border-blue-50 pt-4">
                    <label className="text-sm font-black text-slate-600 flex items-center">
                      導師姓名：
                      <input
                        className="ml-2 border-2 border-slate-200 p-2 rounded-xl outline-none font-bold text-blue-900 focus:border-blue-400 bg-slate-50 focus:bg-white transition"
                        value={teacherName}
                        onChange={(e) => setTeacherName(e.target.value)}
                      />
                    </label>
                    <label className="text-sm font-black text-slate-600 flex items-center">
                      列印日期：
                      <input
                        className="ml-2 border-2 border-slate-200 p-2 rounded-xl outline-none font-bold text-blue-900 focus:border-blue-400 bg-slate-50 focus:bg-white transition"
                        value={printDate}
                        onChange={(e) => setPrintDate(e.target.value)}
                      />
                    </label>
                    <span className="text-xs text-slate-400 font-bold ml-2">
                      💡
                      輸入的姓名與日期會自動套用到下方所有成績單的簽名欄位中。
                    </span>
                  </div>
                </div>

                <div className="w-full max-w-[1050px] mb-8 bg-amber-50/80 p-6 border-2 border-amber-200 rounded-3xl shadow-sm no-print">
                  <h3 className="font-black text-lg flex items-center text-amber-800 mb-3">
                    <Edit3 className="w-5 h-5 mr-2" />{' '}
                    編輯導師備註、問卷或評語區
                  </h3>
                  <p className="text-xs text-amber-700/80 mb-3 font-bold">
                    您在此文字框輸入的所有文字與排版，將會{' '}
                    <strong className="text-rose-600">100% 照實同步列印</strong>{' '}
                    在下方每一張成績單的底部空白處。您可以自由發揮！
                  </p>
                  <textarea
                    className="w-full border-2 border-amber-200 p-4 rounded-xl text-sm h-48 focus:border-amber-400 focus:bg-white transition leading-relaxed font-sans shadow-inner outline-none bg-white/80 font-medium"
                    value={teacherNotes}
                    onChange={(e) => setTeacherNotes(e.target.value)}
                  />
                </div>

                <div className="printable-report-area w-full flex flex-col items-center">
                  {pts.map((stu, i) => {
                    const sD = currentData.map[stu.number],
                      pD = previousData ? previousData.map[stu.number] : null;

                    return (
                      <div
                        key={stu.id}
                        className={`print-page bg-white w-full max-w-[1050px] relative font-sans flex flex-col ${
                          i !== pts.length - 1 ? 'mb-12' : ''
                        }`}
                      >
                        <h1 className="shrink-0 text-center text-2xl font-black bg-blue-50 py-3 border-b-[4px] border-blue-900 mb-4 tracking-widest text-blue-900 flex justify-center items-center rounded-t-xl mx-4 mt-4">
                          <span className="flex-1 text-right pr-4 opacity-0">
                            {compareExamName}
                          </span>
                          <span>
                            {currentSemester} {currentClass} {cExam?.name}{' '}
                            成績單
                          </span>
                          <span className="flex-1 text-right pr-2 text-xs text-blue-800 font-bold opacity-80 flex flex-col leading-none justify-end"></span>
                        </h1>
                        <div className="px-4 shrink-0">
                          <table className="w-full text-center border-collapse border-[3px] border-blue-900 mb-0 text-[13px] table-fixed">
                            <colgroup>
                              {printCols.map((c) => (
                                <col key={c.k} style={{ width: c.w }} />
                              ))}
                            </colgroup>
                            <thead>
                              <tr className="bg-blue-100 text-blue-900 border-b-[3px] border-blue-900">
                                {printCols.map((c) => (
                                  <Td
                                    key={c.k}
                                    className="p-1 font-black text-sm"
                                  >
                                    {c.t}
                                  </Td>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              <tr className="font-black text-[15px]">
                                {printCols.map((c) => (
                                  <Td
                                    key={c.k}
                                    className={`py-2 ${c.bg || ''}`}
                                  >
                                    {ext(sD, stu.number, stu.name, c.k)}
                                  </Td>
                                ))}
                              </tr>
                              <tr className="text-slate-700 font-bold">
                                {printCols.map((c, idx) => (
                                  <Td
                                    key={c.k}
                                    className={`p-1.5 ${
                                      idx < 2 || idx > 11
                                        ? 'bg-slate-100 text-slate-400'
                                        : ''
                                    }`}
                                  >
                                    {idx === 0
                                      ? '該科'
                                      : idx === 1
                                      ? '排名'
                                      : sD?.rankings?.[c.k] || '-'}
                                  </Td>
                                ))}
                              </tr>
                              <tr className="text-slate-600 bg-slate-50 font-bold">
                                {printCols.map((c, idx) => (
                                  <Td
                                    key={c.k}
                                    className={`p-1.5 ${
                                      idx > 11
                                        ? 'bg-slate-200 text-slate-400'
                                        : ''
                                    }`}
                                  >
                                    {idx === 0
                                      ? '上次'
                                      : idx === 1
                                      ? '段考'
                                      : ext(
                                          pD,
                                          stu.number,
                                          stu.name,
                                          c.k,
                                          true
                                        )}
                                  </Td>
                                ))}
                              </tr>
                              <tr>
                                <td
                                  colSpan={printCols.length}
                                  className="h-1.5 bg-blue-900 p-0"
                                ></td>
                              </tr>
                              {stats.ranges.map((row, ri) => (
                                <tr key={ri}>
                                  {ri === 0 && (
                                    <Td
                                      rowSpan={9}
                                      className="font-black text-lg vertical-text bg-blue-50 tracking-widest text-blue-900"
                                      style={{ writingMode: 'vertical-rl' }}
                                    >
                                      人數統計
                                    </Td>
                                  )}
                                  <Td className="py-1.5 font-bold bg-slate-50 text-sm">
                                    {row.label}
                                  </Td>
                                  <Td className="bg-slate-100 text-slate-400">
                                    -
                                  </Td>
                                  <Td className="bg-slate-100 text-slate-400">
                                    -
                                  </Td>
                                  <Td className="font-bold relative">
                                    {row.chi}{' '}
                                    {checkScoreInRange(sD?.chi, row.label) ? (
                                      <span className="absolute top-1/2 -translate-y-1/2 right-1 text-rose-600 text-xs font-black drop-shadow-sm">
                                        ●
                                      </span>
                                    ) : null}
                                  </Td>
                                  <Td className="bg-slate-100 text-slate-400">
                                    -
                                  </Td>
                                  <Td className="bg-slate-100 text-slate-400">
                                    -
                                  </Td>
                                  <Td className="font-bold relative">
                                    {row.eng}{' '}
                                    {checkScoreInRange(sD?.eng, row.label) ? (
                                      <span className="absolute top-1/2 -translate-y-1/2 right-1 text-rose-600 text-xs font-black drop-shadow-sm">
                                        ●
                                      </span>
                                    ) : null}
                                  </Td>
                                  <Td className="font-bold relative">
                                    {row.math}{' '}
                                    {checkScoreInRange(sD?.math, row.label) ? (
                                      <span className="absolute top-1/2 -translate-y-1/2 right-1 text-rose-600 text-xs font-black drop-shadow-sm">
                                        ●
                                      </span>
                                    ) : null}
                                  </Td>
                                  <Td className="font-bold relative">
                                    {row.sci}{' '}
                                    {checkScoreInRange(sD?.sci, row.label) ? (
                                      <span className="absolute top-1/2 -translate-y-1/2 right-1 text-rose-600 text-xs font-black drop-shadow-sm">
                                        ●
                                      </span>
                                    ) : null}
                                  </Td>
                                  <Td className="font-bold relative">
                                    {row.soc}{' '}
                                    {checkScoreInRange(sD?.soc, row.label) ? (
                                      <span className="absolute top-1/2 -translate-y-1/2 right-1 text-rose-600 text-xs font-black drop-shadow-sm">
                                        ●
                                      </span>
                                    ) : null}
                                  </Td>
                                  <Td className="bg-slate-100 text-slate-400">
                                    -
                                  </Td>
                                  {cExam?.customColName && (
                                    <Td className="bg-slate-100 text-slate-400">
                                      -
                                    </Td>
                                  )}
                                  <Td className="bg-slate-100 text-slate-400">
                                    -
                                  </Td>
                                  {ri === 0 && (
                                    <td
                                      colSpan={5}
                                      rowSpan={9}
                                      className="border-[3px] border-blue-900 relative align-middle p-0 bg-white"
                                    >
                                      <div className="flex flex-col w-full h-full justify-center items-center py-2 relative">
                                        <div className="flex-1 flex justify-center items-center w-full px-2 overflow-hidden max-h-[240px]">
                                          <RadarChart
                                            data1={sD || {}}
                                            data2={pD}
                                            classAvg={stats.avg}
                                          />
                                        </div>
                                        <div className="flex items-center justify-center gap-3 text-[12px] font-bold text-slate-700 mt-2 mb-1 bg-slate-50 px-4 py-1.5 rounded-full border border-slate-200 shadow-sm z-10 shrink-0">
                                          <span className="flex items-center">
                                            <span className="w-3 h-3 bg-orange-500 inline-block mr-1.5 rounded-sm"></span>
                                            本次
                                          </span>
                                          <span className="flex items-center">
                                            <span className="w-3 h-0 border-t-[2.5px] border-slate-400 border-dashed inline-block mr-1.5"></span>
                                            對照
                                          </span>
                                          <span className="flex items-center">
                                            <span className="w-3 h-0 border-t-[2px] border-blue-500 border-dashed inline-block mr-1.5"></span>
                                            班平
                                          </span>
                                        </div>
                                      </div>
                                    </td>
                                  )}
                                </tr>
                              ))}
                              <tr className="font-bold bg-slate-50 text-[16px]">
                                <Td className="py-2.5">總計</Td>
                                <Td className="bg-slate-100 text-slate-400">
                                  -
                                </Td>
                                <Td className="bg-slate-100 text-slate-400">
                                  -
                                </Td>
                                <Td>{stats.totalCount}</Td>
                                <Td className="bg-slate-100 text-slate-400">
                                  -
                                </Td>
                                <Td className="bg-slate-100 text-slate-400">
                                  -
                                </Td>
                                <Td>{stats.totalCount}</Td>
                                <Td>{stats.totalCount}</Td>
                                <Td>{stats.totalCount}</Td>
                                <Td>{stats.totalCount}</Td>
                                <Td className="bg-slate-100 text-slate-400">
                                  -
                                </Td>
                                {cExam?.customColName && (
                                  <Td className="bg-slate-100 text-slate-400">
                                    -
                                  </Td>
                                )}
                                <Td>{stats.totalCount}</Td>
                              </tr>
                              {[
                                { l: '最高分', o: stats.max },
                                { l: '高標', o: stats.avg },
                                { l: '平均', o: stats.avg },
                              ].map((r, rIdx) => (
                                <tr
                                  key={r.l}
                                  className={`font-black bg-white ${
                                    rIdx === 2 ? 'text-[16px]' : ''
                                  }`}
                                >
                                  <Td className="py-2">{r.l}</Td>
                                  <Td className="font-bold text-slate-500">
                                    {v(r.o.chi_choice)}
                                  </Td>
                                  <Td className="font-bold text-slate-500">
                                    {v(r.o.chi_written)}
                                  </Td>
                                  <Td className="text-blue-700">
                                    {v(r.o.chi)}
                                  </Td>
                                  <Td className="font-bold text-slate-500">
                                    {v(r.o.eng_choice)}
                                  </Td>
                                  <Td className="font-bold text-slate-500">
                                    {v(r.o.eng_written)}
                                  </Td>
                                  <Td className="text-blue-700">
                                    {v(r.o.eng)}
                                  </Td>
                                  <Td className="text-blue-700">
                                    {v(r.o.math)}
                                  </Td>
                                  <Td className="text-blue-700">
                                    {v(r.o.sci)}
                                  </Td>
                                  <Td className="text-blue-700">
                                    {v(r.o.soc)}
                                  </Td>
                                  <Td className="bg-slate-100 text-slate-400">
                                    -
                                  </Td>
                                  {cExam?.customColName && (
                                    <Td className="bg-slate-100 text-slate-400">
                                      -
                                    </Td>
                                  )}
                                  <Td
                                    className={
                                      r.l === '平均'
                                        ? 'text-blue-700'
                                        : 'bg-slate-100 text-slate-400'
                                    }
                                  >
                                    {r.l === '平均' ? stats.avg.totalAvg : '-'}
                                  </Td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>

                        {/* 完全自由排版的底部備註與簽名區 */}
                        <div className="flex-1 mt-3 mx-4 mb-4 p-4 text-[14px] border-[3px] border-blue-900 flex justify-between bg-white relative rounded-b-xl shadow-inner overflow-hidden">
                          <div className="flex-1 whitespace-pre-wrap text-slate-800 font-bold leading-relaxed pr-6 border-r-[3px] border-dashed border-slate-300 overflow-hidden">
                            {teacherNotes}
                          </div>
                          <div className="w-48 flex flex-col justify-end items-end ml-6 shrink-0 pb-4">
                            <div className="w-full h-16 border-[3px] border-rose-300 flex items-end justify-center pb-2 rounded-2xl bg-rose-50/40 mb-3 shadow-inner">
                              <span className="text-rose-500 font-black tracking-widest text-lg drop-shadow-sm">
                                家長簽章
                              </span>
                            </div>
                            <span className="font-black text-sm text-slate-700 tracking-widest bg-slate-100 px-3 py-1.5 rounded-xl border border-slate-200">
                              導師 {teacherName} 簽章
                            </span>
                          </div>
                          <div className="absolute bottom-2 left-4 text-[10px] text-slate-400 font-bold bg-white px-2">
                            📈 進退步與雷達圖對照基準：【
                            {compareExamName || '上一次段考'}】 | 製表日期：
                            {printDate}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}

        {/* ==========================================
            座位表安排 View
        ========================================== */}
        {activeTab === 'seating' && (
          <div className="p-6 flex flex-col md:flex-row gap-8 animate-fade-in no-print">
            <div className="flex-1 flex flex-col gap-6">
              <div className="flex justify-between items-center bg-white p-5 rounded-2xl shadow-sm border border-sky-100">
                <h2 className="text-2xl font-black flex items-center text-sky-800">
                  <LayoutGrid className="mr-3 w-7 h-7 text-sky-600" />{' '}
                  智慧座位安排
                </h2>
                <div className="flex space-x-3">
                  <label className="text-sm border-2 border-sky-100 p-2 rounded-xl bg-sky-50 font-bold text-sky-900 flex items-center">
                    行{' '}
                    <input
                      type="number"
                      min="3"
                      max="10"
                      className="w-12 text-center outline-none bg-white border border-sky-200 rounded ml-2 focus:border-blue-400"
                      value={gridConfig.rows}
                      onChange={(e) =>
                        setGridConfig({
                          ...gridConfig,
                          rows: Number(e.target.value),
                        })
                      }
                    />
                  </label>
                  <label className="text-sm border-2 border-sky-100 p-2 rounded-xl bg-sky-50 font-bold text-sky-900 flex items-center">
                    列{' '}
                    <input
                      type="number"
                      min="3"
                      max="10"
                      className="w-12 text-center outline-none bg-white border border-sky-200 rounded ml-2 focus:border-blue-400"
                      value={gridConfig.cols}
                      onChange={(e) =>
                        setGridConfig({
                          ...gridConfig,
                          cols: Number(e.target.value),
                        })
                      }
                    />
                  </label>
                  <button
                    onClick={() => {
                      showConfirm('確定清空全班座位？', () => {
                        setSeats(
                          Array(gridConfig.rows * gridConfig.cols).fill(null)
                        );
                        setDisabledSeats([]);
                        setSelectedActionSeat(null);
                        setSelectedUnassignedId(null);
                      });
                    }}
                    className="text-rose-600 border-2 border-rose-200 px-4 rounded-xl text-sm bg-white hover:bg-rose-50 font-black shadow-sm hover:shadow transition"
                  >
                    清空重置
                  </button>
                </div>
              </div>
              <div className="bg-slate-50 p-8 rounded-3xl border-[4px] border-slate-200 relative shadow-inner">
                <div className="w-1/2 mx-auto bg-gradient-to-b from-emerald-600 to-emerald-800 text-white text-center py-3 rounded-b-2xl mb-10 font-black tracking-widest shadow-lg text-lg border-2 border-emerald-900">
                  黑板 (講台)
                </div>
                <div
                  className="grid gap-4 mx-auto"
                  style={{
                    gridTemplateColumns: `repeat(${gridConfig.cols}, minmax(0,1fr))`,
                    maxWidth: `${gridConfig.cols * 110}px`,
                  }}
                >
                  {Array.from({
                    length: gridConfig.rows * gridConfig.cols,
                  }).map((_, i) => {
                    const stuNum = extractNumSafely(seats[i]);
                    const stu =
                      stuNum !== null
                        ? mockStudents.find((s) => Number(s.number) === stuNum)
                        : null;
                    const isDup = stu
                      ? savedSeatings.some((r) =>
                          ensureArray(r.seats).includes(stu.number)
                        )
                      : false;
                    return (
                      <div
                        key={i}
                        onClick={() => handleSeatClick(i)}
                        className={`h-28 flex items-center justify-center flex-col rounded-2xl shadow-sm cursor-pointer border-[3px] bg-white relative transition-all ${
                          selectedActionSeat === i
                            ? 'border-amber-400 ring-[5px] ring-amber-200 z-10 transform scale-110 shadow-xl'
                            : disabledSeats.includes(i)
                            ? 'border-slate-300 bg-slate-200 opacity-60'
                            : isDup
                            ? 'border-rose-400 bg-rose-50 shadow-rose-200'
                            : 'border-slate-200 hover:border-sky-400 hover:shadow-md'
                        }`}
                      >
                        {isDup && (
                          <span
                            className="absolute -top-2 -right-2 text-[10px] bg-rose-500 text-white px-1.5 py-0.5 rounded-full shadow-md font-black border border-white"
                            title="歷史紀錄中曾坐過此位"
                          >
                            !
                          </span>
                        )}
                        {stu ? (
                          <>
                            <span
                              className={`text-2xl font-black mb-1 ${
                                stu.gender === 'M'
                                  ? 'text-blue-600'
                                  : 'text-pink-600'
                              }`}
                            >
                              {stu.number}
                            </span>
                            <span className="text-sm font-black text-slate-800 tracking-wider">
                              {stu.name}
                            </span>
                          </>
                        ) : disabledSeats.includes(i) ? (
                          <span className="text-slate-400 font-black text-3xl">
                            ✕
                          </span>
                        ) : (
                          <span className="text-slate-300 text-xs font-bold">
                            座位 {i + 1}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
                {selectedActionSeat !== null && (
                  <div className="absolute top-4 left-4 right-4 bg-amber-50 border-4 border-amber-300 p-3 flex flex-wrap gap-3 items-center text-sm rounded-2xl shadow-xl z-20">
                    <span className="font-black text-amber-900 bg-amber-200 px-3 py-1.5 rounded-lg shadow-sm">
                      座位 {selectedActionSeat + 1} 操作
                    </span>
                    {seats[selectedActionSeat] !== null ? (
                      <>
                        <span className="text-amber-800 font-bold">
                          點選另一座位即可交換，或：
                        </span>
                        <button
                          onClick={() => {
                            const n = [...seats];
                            n[selectedActionSeat] = null;
                            setSeats(n);
                            setSelectedActionSeat(null);
                          }}
                          className="bg-rose-100 text-rose-700 px-4 py-1.5 rounded-lg font-black hover:bg-rose-200 shadow-sm transition transform hover:-translate-y-0.5"
                        >
                          將學生移出
                        </button>
                      </>
                    ) : disabledSeats.includes(selectedActionSeat) ? (
                      <>
                        <span className="text-amber-800 font-bold">
                          此位目前為走道或無效區。
                        </span>
                        <button
                          onClick={() => {
                            setDisabledSeats(
                              disabledSeats.filter(
                                (x) => x !== selectedActionSeat
                              )
                            );
                            setSelectedActionSeat(null);
                          }}
                          className="bg-emerald-100 text-emerald-700 px-4 py-1.5 rounded-lg font-black hover:bg-emerald-200 shadow-sm transition transform hover:-translate-y-0.5"
                        >
                          恢復成可用座位
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          onClick={() => {
                            setDisabledSeats([
                              ...disabledSeats,
                              selectedActionSeat,
                            ]);
                            setSelectedActionSeat(null);
                          }}
                          className="bg-slate-200 px-4 py-1.5 rounded-lg hover:bg-slate-300 font-black text-slate-700 shadow-sm transition"
                        >
                          設為走道(停用)
                        </button>
                        <button
                          onClick={() => {
                            let n = [...seats];
                            let st = [...mockStudents]
                              .sort((a, b) => a.number - b.number)
                              .filter((s) => !n.includes(s.number));
                            let c = selectedActionSeat;
                            while (st.length > 0 && c < n.length) {
                              if (!n[c] && !disabledSeats.includes(c))
                                n[c] = st.shift().number;
                              c++;
                            }
                            setSeats(n);
                            setSelectedActionSeat(null);
                          }}
                          className="bg-sky-100 text-sky-800 px-4 py-1.5 rounded-lg font-black hover:bg-sky-200 shadow-sm transition"
                        >
                          從此格開始 依座號排滿
                        </button>
                        <button
                          onClick={() => {
                            let n = [...seats];
                            let st = [...mockStudents]
                              .sort(() => Math.random() - 0.5)
                              .filter((s) => !n.includes(s.number));
                            let c = selectedActionSeat;
                            while (st.length > 0 && c < n.length) {
                              if (!n[c] && !disabledSeats.includes(c))
                                n[c] = st.shift().number;
                              c++;
                            }
                            setSeats(n);
                            setSelectedActionSeat(null);
                          }}
                          className="bg-purple-100 text-purple-800 px-4 py-1.5 rounded-lg font-black hover:bg-purple-200 shadow-sm transition"
                        >
                          從此格開始 隨機排滿
                        </button>
                      </>
                    )}
                    <button
                      onClick={() => setSelectedActionSeat(null)}
                      className="ml-auto text-slate-400 hover:text-slate-600 px-3 py-1 font-black bg-white rounded-lg shadow-sm border border-slate-200 transition"
                    >
                      ✕ 取消
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="w-[360px] flex flex-col gap-6">
              <div className="bg-white p-5 rounded-2xl shadow-sm border border-sky-100">
                <h3 className="font-black text-sky-900 border-b-2 border-sky-50 pb-2 mb-4">
                  一鍵全自動排座
                </h3>
                <div className="grid grid-cols-2 gap-3 mb-2">
                  <button
                    onClick={() => {
                      let len = gridConfig.rows * gridConfig.cols;
                      let n = Array.from({ length: len }).map(
                        (_, i) => seats[i] || null
                      );
                      let st = [...mockStudents]
                        .sort(() => Math.random() - 0.5)
                        .filter((s) => !n.includes(s.number));
                      for (let i = 0; i < n.length; i++)
                        if (
                          !n[i] &&
                          !disabledSeats.includes(i) &&
                          st.length > 0
                        )
                          n[i] = st.shift().number;
                      setSeats(n);
                      setSelectedActionSeat(null);
                      setSelectedUnassignedId(null);
                    }}
                    className="bg-slate-100 hover:bg-slate-200 text-slate-700 py-3 rounded-xl flex flex-col items-center justify-center font-black transition shadow-sm hover:-translate-y-0.5"
                  >
                    <RefreshCw className="w-5 h-5 mb-1.5 text-slate-500" />{' '}
                    隨機打亂
                  </button>
                  <button
                    onClick={() => {
                      let len = gridConfig.rows * gridConfig.cols;
                      let n = Array.from({ length: len }).map(
                        (_, i) => seats[i] || null
                      );
                      let st = [...mockStudents].filter(
                        (s) => !n.includes(s.number)
                      );
                      let boys = st
                          .filter((s) => s.gender === 'M')
                          .sort(() => Math.random() - 0.5),
                        girls = st
                          .filter((s) => s.gender === 'F')
                          .sort(() => Math.random() - 0.5);
                      for (let r = 0; r < gridConfig.rows; r++)
                        for (let c = 0; c < gridConfig.cols; c++) {
                          const i = r * gridConfig.cols + c;
                          if (!n[i] && !disabledSeats.includes(i)) {
                            if ((r + c) % 2 === 0)
                              n[i] =
                                boys.length > 0
                                  ? boys.shift().number
                                  : girls.length > 0
                                  ? girls.shift().number
                                  : null;
                            else
                              n[i] =
                                girls.length > 0
                                  ? girls.shift().number
                                  : boys.length > 0
                                  ? boys.shift().number
                                  : null;
                          }
                        }
                      setSeats(n);
                      setSelectedActionSeat(null);
                      setSelectedUnassignedId(null);
                    }}
                    className="bg-indigo-50 hover:bg-indigo-100 text-indigo-800 py-3 rounded-xl flex flex-col items-center justify-center border border-indigo-200 font-black transition shadow-sm hover:-translate-y-0.5"
                  >
                    <Users className="w-5 h-5 mb-1.5" /> 男女梅花座
                  </button>
                  <button
                    onClick={() => {
                      let len = gridConfig.rows * gridConfig.cols;
                      let n = Array.from({ length: len }).map(
                        (_, i) => seats[i] || null
                      );
                      let st = [...mockStudents]
                        .sort((a, b) => a.number - b.number)
                        .filter((s) => !n.includes(s.number));
                      for (let i = 0; i < n.length; i++)
                        if (
                          !n[i] &&
                          !disabledSeats.includes(i) &&
                          st.length > 0
                        )
                          n[i] = st.shift().number;
                      setSeats(n);
                      setSelectedActionSeat(null);
                      setSelectedUnassignedId(null);
                    }}
                    className="col-span-2 bg-gradient-to-r from-sky-400 to-blue-500 hover:from-sky-500 hover:to-blue-600 text-white shadow-md py-3 rounded-xl font-black transition transform hover:-translate-y-0.5"
                  >
                    依座號順序填滿全班
                  </button>
                </div>
              </div>
              <div className="bg-white p-5 rounded-2xl shadow-sm border border-sky-100 flex-1 flex flex-col min-h-[300px]">
                <h3 className="font-black text-sky-900 border-b-2 border-sky-50 pb-2 mb-4 flex justify-between items-center">
                  尚未安排名單{' '}
                  <span className="bg-sky-100 text-sky-800 px-3 py-1 rounded-full text-xs font-bold shadow-inner">
                    {
                      mockStudents.filter((s) => !seats.includes(s.number))
                        .length
                    }{' '}
                    人
                  </span>
                </h3>
                {selectedUnassignedId ? (
                  <div className="bg-amber-100 text-amber-900 text-xs p-3 rounded-xl mb-3 font-bold animate-pulse shadow-sm border border-amber-300 flex justify-between items-center">
                    <span>已選取，請點擊左側空位。</span>
                    <button
                      onClick={() => setSelectedUnassignedId(null)}
                      className="bg-amber-200 hover:bg-amber-300 px-2 py-1 rounded shadow-sm transition"
                    >
                      取消
                    </button>
                  </div>
                ) : (
                  <div className="text-xs text-slate-500 mb-3 bg-slate-50 p-2 rounded-lg border border-slate-200 font-medium">
                    💡 點選下方學生，再點選左側空位即可手動入座。
                  </div>
                )}
                <div className="flex-1 overflow-y-auto pr-2 space-y-2 custom-scrollbar">
                  {mockStudents.filter((s) => !seats.includes(s.number))
                    .length === 0 ? (
                    <div className="text-center text-emerald-500 font-black py-10">
                      所有學生皆已入座 🎉
                    </div>
                  ) : (
                    mockStudents
                      .sort((a, b) => a.number - b.number)
                      .filter((s) => !seats.includes(s.number))
                      .map((student) => (
                        <div
                          key={student.id}
                          onClick={() => {
                            setSelectedUnassignedId(student.number);
                            setSelectedActionSeat(null);
                          }}
                          className={`p-2.5 border-2 rounded-xl cursor-pointer flex items-center justify-between transition-all ${
                            selectedUnassignedId === student.number
                              ? 'bg-amber-50 border-amber-400 shadow-md transform scale-[1.02]'
                              : 'border-slate-100 hover:bg-slate-50 bg-white shadow-sm'
                          }`}
                        >
                          <div className="flex items-center">
                            <div
                              className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-black mr-3 shadow-inner ${
                                student.gender === 'M'
                                  ? 'bg-blue-100 text-blue-700'
                                  : 'bg-pink-100 text-pink-700'
                              }`}
                            >
                              {student.number}
                            </div>
                            <span className="font-black text-sm text-slate-800">
                              {student.name}
                            </span>
                          </div>
                          <span
                            className={`text-[10px] ${
                              selectedUnassignedId === student.number
                                ? 'text-amber-600 font-black'
                                : 'text-slate-400 font-bold'
                            }`}
                          >
                            選取
                          </span>
                        </div>
                      ))
                  )}
                </div>
              </div>
              <div className="bg-white p-5 rounded-2xl shadow-sm border border-sky-100">
                <h3 className="font-black text-sky-900 border-b-2 border-sky-50 pb-2 mb-4 flex items-center">
                  <Bookmark className="w-5 h-5 mr-2 text-yellow-500" />{' '}
                  座位表記憶庫
                </h3>
                <div className="flex space-x-2 mb-4">
                  <input
                    type="text"
                    placeholder="例: 段考特別座"
                    className="flex-1 border-2 border-slate-200 rounded-xl p-2 text-sm focus:border-yellow-400 outline-none transition"
                    value={newSeatingName}
                    onChange={(e) => setNewSeatingName(e.target.value)}
                  />
                  <button
                    onClick={() => {
                      if (!newSeatingName) return showAlert('請先輸入記憶名稱');
                      setSavedSeatings([
                        ...savedSeatings,
                        {
                          id: Date.now(),
                          name: newSeatingName,
                          seats: [...seats],
                          disabled: [...disabledSeats],
                          config: { ...gridConfig },
                        },
                      ]);
                      setNewSeatingName('');
                      showAlert('已儲存至記憶清單中！');
                    }}
                    className="bg-gradient-to-r from-yellow-400 to-amber-500 text-white px-4 py-2 rounded-xl text-sm font-black shadow-md hover:shadow-lg transition hover:-translate-y-0.5"
                  >
                    記憶
                  </button>
                </div>
                <div className="space-y-2 max-h-40 overflow-y-auto custom-scrollbar pr-1">
                  {savedSeatings.length === 0 ? (
                    <p className="text-xs text-slate-400 text-center py-4 font-bold">
                      目前沒有儲存的紀錄
                    </p>
                  ) : (
                    savedSeatings.map((s) => (
                      <div
                        key={s.id}
                        className="flex justify-between items-center bg-slate-50 border border-slate-200 p-2.5 rounded-xl text-sm hover:bg-white transition shadow-sm"
                      >
                        <span
                          className="font-black text-slate-700 truncate mr-2"
                          title={s.name}
                        >
                          {s.name}
                        </span>
                        <div className="space-x-2 flex-shrink-0">
                          <button
                            onClick={() => {
                              setGridConfig(s.config);
                              setSeats([...s.seats]);
                              setDisabledSeats([...s.disabled]);
                              setSelectedActionSeat(null);
                            }}
                            className="text-blue-600 hover:text-blue-800 bg-blue-50 px-2 py-1 rounded font-black transition"
                          >
                            讀取
                          </button>
                          <button
                            onClick={() =>
                              showConfirm(
                                `確定刪除「${s.name}」座位紀錄？`,
                                () =>
                                  setSavedSeatings((prev) =>
                                    prev.filter((x) => x.id !== s.id)
                                  )
                              )
                            }
                            className="text-rose-500 hover:text-rose-700 bg-rose-50 px-2 py-1 rounded font-black transition"
                          >
                            刪除
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==========================================
            幹部與掃地工作 View
        ========================================== */}
        {activeTab === 'roles' &&
          (() => {
            const assignedCadreNums = roles
              .filter((r) => r.type === '幹部')
              .flatMap((c) => c.assignees);
            const assignedSweepNums = sweeps.flatMap((s) => s.assignees);

            return (
              <div className="p-6 flex flex-col lg:flex-row gap-8 animate-fade-in no-print">
                {/* 左側選單 */}
                <div className="w-full lg:w-[320px] flex flex-col gap-6">
                  <div className="bg-white p-6 rounded-3xl shadow-sm border border-sky-100 sticky top-20">
                    <h3 className="font-black text-xl text-sky-900 border-b-2 border-sky-50 pb-3 mb-4">
                      人員指派區
                    </h3>
                    {selectedAssigneeId ? (
                      <div className="bg-amber-100 border-2 border-amber-300 text-amber-900 text-sm p-4 rounded-xl mb-4 shadow-md font-black flex justify-between items-center animate-pulse">
                        <span>
                          已選取：{selectedAssigneeId}號{' '}
                          {
                            mockStudents.find(
                              (s) =>
                                Number(s.number) === Number(selectedAssigneeId)
                            )?.name
                          }
                        </span>
                        <button
                          onClick={() => setSelectedAssigneeId(null)}
                          className="text-amber-700 hover:text-white hover:bg-amber-600 bg-white px-3 py-1 rounded-lg shadow-sm text-xs transition border border-amber-300"
                        >
                          取消
                        </button>
                      </div>
                    ) : (
                      <p className="text-xs text-sky-700 font-bold mb-4 bg-sky-50 p-3 rounded-xl border border-sky-100 leading-relaxed shadow-sm">
                        👆
                        請先在下方點擊一名學生，再去右側點擊要指派的職位/掃地框塊。
                      </p>
                    )}
                    <div className="h-[55vh] overflow-y-auto custom-scrollbar pr-3 space-y-2">
                      {[...mockStudents]
                        .sort((a, b) => a.number - b.number)
                        .map((s) => {
                          const hasCadre = assignedCadreNums.includes(
                            Number(s.number)
                          );
                          const hasSweep = assignedSweepNums.includes(
                            Number(s.number)
                          );
                          return (
                            <div
                              key={s.id}
                              onClick={() => setSelectedAssigneeId(s.number)}
                              className={`p-2.5 border-2 rounded-xl cursor-pointer flex items-center justify-between transition-all shadow-sm ${
                                Number(selectedAssigneeId) === Number(s.number)
                                  ? 'bg-amber-50 border-amber-400 shadow-md ring-[4px] ring-amber-100 transform scale-[1.02]'
                                  : 'bg-white border-slate-100 hover:border-sky-300 hover:bg-sky-50'
                              }`}
                            >
                              <div className="flex items-center">
                                <div
                                  className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-black mr-3 shadow-inner ${
                                    s.gender === 'M'
                                      ? 'bg-blue-100 text-blue-700'
                                      : 'bg-pink-100 text-pink-700'
                                  }`}
                                >
                                  {s.number}
                                </div>
                                <span className="font-black text-slate-800 text-[15px]">
                                  {s.name}
                                </span>
                              </div>
                              <div className="flex space-x-1.5 flex-col items-end gap-1">
                                {!hasCadre && (
                                  <span
                                    className="text-[10px] font-bold bg-rose-100 text-rose-700 px-2 py-0.5 rounded border border-rose-200"
                                    title="未當幹部"
                                  >
                                    缺幹部
                                  </span>
                                )}
                                {!hasSweep && (
                                  <span
                                    className="text-[10px] font-bold bg-orange-100 text-orange-700 px-2 py-0.5 rounded border border-orange-200"
                                    title="未排掃地"
                                  >
                                    缺掃地
                                  </span>
                                )}
                                {hasCadre && hasSweep && (
                                  <span
                                    className="w-3 h-3 rounded-full bg-emerald-400 shadow-inner"
                                    title="已排滿"
                                  ></span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  </div>
                </div>

                {/* 右側內容區 */}
                <div className="flex-1 flex flex-col gap-8">
                  {/* 班級幹部區 */}
                  <div className="bg-white p-8 rounded-3xl shadow-sm border border-slate-200">
                    <div className="flex justify-between items-center border-b-2 border-slate-100 pb-4 mb-6">
                      <h2 className="text-2xl font-black flex items-center text-indigo-900 tracking-widest">
                        <Users className="mr-3 w-7 h-7 text-indigo-600" />{' '}
                        班級幹部安排
                      </h2>
                      <div className="flex space-x-3">
                        <button
                          onClick={handleSaveHistory}
                          className="text-sm bg-amber-100 text-amber-800 px-4 py-2 rounded-xl font-black shadow-sm hover:bg-amber-200 border border-amber-200 transition transform hover:-translate-y-0.5"
                        >
                          📝 將此名單存入歷史防呆
                        </button>
                        <button
                          onClick={() => handleAddRole('cadre')}
                          className="text-sm bg-indigo-50 text-indigo-700 px-4 py-2 rounded-xl font-black border border-indigo-200 shadow-sm hover:bg-indigo-100 transition flex items-center transform hover:-translate-y-0.5"
                        >
                          <Plus className="w-4 h-4 mr-1" />
                          新增幹部
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
                      {roles
                        .filter((r) => r.type === '幹部')
                        .map((c) => (
                          <div
                            key={c.id}
                            onClick={() => handleAssign('cadre', c.id)}
                            className={`p-4 rounded-2xl border-[3px] transition-all cursor-pointer ${
                              selectedAssigneeId
                                ? 'border-amber-400 hover:bg-amber-50 shadow-md ring-4 ring-amber-100'
                                : 'border-slate-200 bg-slate-50 hover:border-indigo-400 hover:bg-indigo-50 hover:shadow-sm'
                            } flex flex-col min-h-[110px]`}
                          >
                            <div className="flex justify-between items-start mb-3">
                              <span className="font-black text-indigo-900 text-sm tracking-wider bg-indigo-100 px-2 py-0.5 rounded border border-indigo-200">
                                {c.name}
                              </span>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  showConfirm('確定刪除此職位?', () =>
                                    setRoles((prev) =>
                                      prev.filter((x) => x.id !== c.id)
                                    )
                                  );
                                }}
                                className="text-slate-400 hover:text-rose-500 bg-white rounded p-1 shadow-sm"
                              >
                                <Trash className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <div className="flex-1 flex flex-wrap gap-2 items-start content-start">
                              {c.assignees.length === 0 ? (
                                <span className="text-xs text-slate-400 font-bold italic mt-1">
                                  點擊指派學生...
                                </span>
                              ) : null}
                              {c.assignees.map((val, idx) => {
                                const stu = getSafeStudent(val, mockStudents);
                                if (!stu) return null;
                                return (
                                  <div
                                    key={idx}
                                    className="bg-indigo-600 text-white text-xs font-black px-2.5 py-1.5 rounded-lg shadow-md flex items-center"
                                  >
                                    {stu.number}號 {stu.name}
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleRemoveAssignee(
                                          'cadre',
                                          c.id,
                                          stu.number
                                        );
                                      }}
                                      className="ml-2 bg-indigo-700 hover:bg-rose-500 hover:text-white text-indigo-200 w-5 h-5 rounded-full flex items-center justify-center transition"
                                    >
                                      ✕
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>

                  {/* 小老師區 */}
                  <div className="bg-white p-8 rounded-3xl shadow-sm border border-slate-200">
                    <div className="flex justify-between items-center border-b-2 border-slate-100 pb-4 mb-6">
                      <h2 className="text-2xl font-black flex items-center text-teal-900 tracking-widest">
                        <BookOpen className="mr-3 w-7 h-7 text-teal-600" />{' '}
                        各科小老師安排
                      </h2>
                      <button
                        onClick={() => handleAddRole('rep')}
                        className="text-sm bg-teal-50 text-teal-800 px-4 py-2 rounded-xl font-black border border-teal-200 shadow-sm hover:bg-teal-100 transition flex items-center transform hover:-translate-y-0.5"
                      >
                        <Plus className="w-4 h-4 mr-1" />
                        新增小老師
                      </button>
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
                      {roles
                        .filter((r) => r.type === '小老師')
                        .map((c) => (
                          <div
                            key={c.id}
                            onClick={() => handleAssign('rep', c.id)}
                            className={`p-4 rounded-2xl border-[3px] transition-all cursor-pointer ${
                              selectedAssigneeId
                                ? 'border-amber-400 hover:bg-amber-50 shadow-md ring-4 ring-amber-100'
                                : 'border-slate-200 bg-slate-50 hover:border-teal-400 hover:bg-teal-50 hover:shadow-sm'
                            } flex flex-col min-h-[110px]`}
                          >
                            <div className="flex justify-between items-start mb-3">
                              <span className="font-black text-teal-900 text-sm tracking-wider bg-teal-100 px-2 py-0.5 rounded border border-teal-200">
                                {c.name}
                              </span>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  showConfirm('確定刪除此職位?', () =>
                                    setRoles((prev) =>
                                      prev.filter((x) => x.id !== c.id)
                                    )
                                  );
                                }}
                                className="text-slate-400 hover:text-rose-500 bg-white rounded p-1 shadow-sm"
                              >
                                <Trash className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <div className="flex-1 flex flex-wrap gap-2 items-start content-start">
                              {c.assignees.length === 0 ? (
                                <span className="text-xs text-slate-400 font-bold italic mt-1">
                                  點擊指派學生...
                                </span>
                              ) : null}
                              {c.assignees.map((val, idx) => {
                                const stu = getSafeStudent(val, mockStudents);
                                if (!stu) return null;
                                return (
                                  <div
                                    key={idx}
                                    className="bg-teal-600 text-white text-xs font-black px-2.5 py-1.5 rounded-lg shadow-md flex items-center"
                                  >
                                    {stu.number}號 {stu.name}
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleRemoveAssignee(
                                          'rep',
                                          c.id,
                                          stu.number
                                        );
                                      }}
                                      className="ml-2 bg-teal-700 hover:bg-rose-500 hover:text-white text-teal-200 w-5 h-5 rounded-full flex items-center justify-center transition"
                                    >
                                      ✕
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>

                  {/* 掃地工作區 */}
                  <div className="bg-white p-8 rounded-3xl shadow-sm border border-slate-200">
                    <div className="flex justify-between items-center border-b-2 border-slate-100 pb-4 mb-6">
                      <h2 className="text-2xl font-black flex items-center text-emerald-900 tracking-widest">
                        <RefreshCw className="mr-3 w-7 h-7 text-emerald-600" />{' '}
                        掃地工作安排
                      </h2>
                      <button
                        onClick={() => handleAddRole('sweep')}
                        className="text-sm bg-emerald-50 text-emerald-800 px-4 py-2 rounded-xl font-black border border-emerald-200 shadow-sm hover:bg-emerald-100 transition flex items-center transform hover:-translate-y-0.5"
                      >
                        <Plus className="w-4 h-4 mr-1" />
                        新增掃地區域
                      </button>
                    </div>

                    <div className="space-y-8">
                      <div className="bg-emerald-50/50 p-6 rounded-2xl border-2 border-emerald-100">
                        <h3 className="text-lg font-black text-emerald-800 bg-emerald-200 border-2 border-emerald-300 inline-block px-4 py-1.5 rounded-xl mb-5 shadow-sm tracking-widest">
                          內掃區
                        </h3>
                        <div className="grid grid-cols-2 md:grid-cols-3 gap-5">
                          {sweeps
                            .filter((s) => s.type === '內掃')
                            .map((s) => (
                              <div
                                key={s.id}
                                onClick={() => handleAssign('sweep', s.id)}
                                className={`p-4 rounded-2xl border-[3px] transition-all cursor-pointer ${
                                  selectedAssigneeId
                                    ? 'border-amber-400 hover:bg-amber-50 shadow-md ring-4 ring-amber-100'
                                    : 'border-emerald-200 bg-white hover:border-emerald-500 hover:shadow-md'
                                } flex flex-col min-h-[110px]`}
                              >
                                <div className="flex justify-between items-start mb-3">
                                  <span className="font-black text-emerald-900 text-sm tracking-wide bg-emerald-50 px-2 py-0.5 rounded border border-emerald-100">
                                    {s.name}
                                  </span>
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      showConfirm('確定刪除此區域?', () =>
                                        setSweeps((prev) =>
                                          prev.filter((x) => x.id !== s.id)
                                        )
                                      );
                                    }}
                                    className="text-slate-400 hover:text-rose-500 bg-slate-50 rounded p-1 shadow-sm"
                                  >
                                    <Trash className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                                <div className="flex-1 flex flex-wrap gap-2">
                                  {s.assignees.length === 0 ? (
                                    <span className="text-xs text-emerald-300 font-bold italic mt-1">
                                      點擊指派...
                                    </span>
                                  ) : null}
                                  {s.assignees.map((val, idx) => {
                                    const stu = getSafeStudent(
                                      val,
                                      mockStudents
                                    );
                                    if (!stu) return null;
                                    return (
                                      <div
                                        key={idx}
                                        className="bg-emerald-600 text-white text-xs font-black px-2.5 py-1.5 rounded-lg shadow-md flex items-center"
                                      >
                                        {stu.number}號 {stu.name}
                                        <button
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleRemoveAssignee(
                                              'sweep',
                                              s.id,
                                              stu.number
                                            );
                                          }}
                                          className="ml-1.5 bg-emerald-700 hover:bg-rose-500 w-5 h-5 rounded-full flex items-center justify-center transition"
                                        >
                                          ✕
                                        </button>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            ))}
                        </div>
                      </div>

                      <div className="bg-sky-50/50 p-6 rounded-2xl border-2 border-sky-100">
                        <h3 className="text-lg font-black text-sky-800 bg-sky-200 border-2 border-sky-300 inline-block px-4 py-1.5 rounded-xl mb-5 shadow-sm tracking-widest">
                          外掃區
                        </h3>
                        <div className="grid grid-cols-2 md:grid-cols-3 gap-5">
                          {sweeps
                            .filter((s) => s.type === '外掃')
                            .map((s) => (
                              <div
                                key={s.id}
                                onClick={() => handleAssign('sweep', s.id)}
                                className={`p-4 rounded-2xl border-[3px] transition-all cursor-pointer ${
                                  selectedAssigneeId
                                    ? 'border-amber-400 hover:bg-amber-50 shadow-md ring-4 ring-amber-100'
                                    : 'border-sky-200 bg-white hover:border-sky-500 hover:shadow-md'
                                } flex flex-col min-h-[110px]`}
                              >
                                <div className="flex justify-between items-start mb-3">
                                  <span className="font-black text-sky-900 text-sm tracking-wide bg-sky-50 px-2 py-0.5 rounded border border-sky-100">
                                    {s.name}
                                  </span>
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      showConfirm('確定刪除此區域?', () =>
                                        setSweeps((prev) =>
                                          prev.filter((x) => x.id !== s.id)
                                        )
                                      );
                                    }}
                                    className="text-slate-400 hover:text-rose-500 bg-slate-50 rounded p-1 shadow-sm"
                                  >
                                    <Trash className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                                <div className="flex-1 flex flex-wrap gap-2">
                                  {s.assignees.length === 0 ? (
                                    <span className="text-xs text-sky-300 font-bold italic mt-1">
                                      點擊指派...
                                    </span>
                                  ) : null}
                                  {s.assignees.map((val, idx) => {
                                    const stu = getSafeStudent(
                                      val,
                                      mockStudents
                                    );
                                    if (!stu) return null;
                                    return (
                                      <div
                                        key={idx}
                                        className="bg-sky-600 text-white text-xs font-black px-2.5 py-1.5 rounded-lg shadow-md flex items-center"
                                      >
                                        {stu.number}號 {stu.name}
                                        <button
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleRemoveAssignee(
                                              'sweep',
                                              s.id,
                                              stu.number
                                            );
                                          }}
                                          className="ml-1.5 bg-sky-700 hover:bg-rose-500 w-5 h-5 rounded-full flex items-center justify-center transition"
                                        >
                                          ✕
                                        </button>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

        {/* ==========================================
            班級配置表列印 (座位/幹部/掃地 統整) View
        ========================================== */}
        {activeTab === 'classLayoutPrint' &&
          (() => {
            const cadresList = roles.filter((r) => r.type === '幹部');
            const cadresMid = Math.max(Math.ceil(cadresList.length / 2), 1);
            const cadresCols = [
              cadresList.slice(0, cadresMid),
              cadresList.slice(cadresMid),
            ];

            const repsList = roles.filter((r) => r.type === '小老師');
            const repsMid = Math.max(Math.ceil(repsList.length / 2), 1);
            const repsCols = [
              repsList.slice(0, repsMid),
              repsList.slice(repsMid),
            ];

            const handlePrint = (type) => {
              setLayoutPrintType(type);
              setTimeout(() => {
                window.print();
                setLayoutPrintType('all');
              }, 300);
            };

            return (
              <div className="p-6 bg-slate-100 min-h-screen flex flex-col items-center pb-20 no-print-bg animate-fade-in">
                <div className="mb-8 w-full max-w-[1100px] bg-white p-6 rounded-3xl shadow-sm border border-blue-100 flex justify-between items-center no-print">
                  <button
                    onClick={() => setActiveTab('seating')}
                    className="px-5 py-2.5 border-2 border-slate-200 rounded-xl font-black text-slate-600 hover:bg-slate-50 hover:text-slate-800 transition"
                  >
                    返回
                  </button>
                  <div className="flex space-x-3">
                    <button
                      onClick={() => handlePrint('roles')}
                      className="bg-indigo-100 text-indigo-800 px-6 py-3 rounded-xl hover:bg-indigo-200 font-black flex items-center transition shadow-sm border border-indigo-200"
                    >
                      <Users className="w-5 h-5 mr-2" /> 僅印座位與幹部表
                      (第一頁)
                    </button>
                    <button
                      onClick={() => handlePrint('sweeps')}
                      className="bg-emerald-100 text-emerald-800 px-6 py-3 rounded-xl hover:bg-emerald-200 font-black flex items-center transition shadow-sm border border-emerald-200"
                    >
                      <RefreshCw className="w-5 h-5 mr-2" /> 僅印掃地分配表
                      (第二頁)
                    </button>
                    <button
                      onClick={() => handlePrint('all')}
                      className="bg-gradient-to-r from-blue-600 to-indigo-600 text-white px-8 py-3 rounded-xl shadow-lg hover:shadow-xl font-black flex items-center transition transform hover:-translate-y-0.5"
                    >
                      <Printer className="w-5 h-5 mr-2" /> 雙頁完整列印
                    </button>
                  </div>
                </div>

                <div className="printable-report-area w-full flex flex-col items-center pt-4">
                  {/* 第 1 頁：座位表 + 班級幹部 + 小老師 */}
                  <div
                    className={`print-page bg-white w-full max-w-[1100px] relative font-sans flex flex-col mb-12 ${
                      layoutPrintType === 'sweeps'
                        ? 'print-hidden no-print'
                        : ''
                    }`}
                  >
                    <h1 className="shrink-0 text-center text-4xl font-black border-b-[5px] border-blue-900 pb-4 mb-6 tracking-widest text-blue-900 drop-shadow-sm mt-4">
                      {currentSemester} {currentClass} 班級配置表
                    </h1>

                    <div className="flex gap-6 flex-1 overflow-hidden h-full">
                      {/* 左側：座位表 (佔 50%) */}
                      <div className="w-[50%] flex flex-col h-full min-h-0">
                        <h2 className="shrink-0 text-2xl font-black border-l-[8px] border-blue-600 pl-4 mb-4 text-blue-900 tracking-widest flex items-center bg-blue-50 py-2 rounded-r-xl">
                          <LayoutGrid className="mr-2" /> 班級座位表
                        </h2>
                        <div className="bg-slate-50 p-4 rounded-3xl border-[3px] border-slate-300 flex-1 flex flex-col shadow-inner overflow-hidden min-h-0">
                          <div className="w-1/2 mx-auto bg-gradient-to-b from-emerald-700 to-emerald-900 text-white text-center py-2 rounded-b-xl mb-4 font-black tracking-widest shadow-md text-base border-2 border-emerald-950 shrink-0">
                            黑 板 (講 台)
                          </div>
                          <div
                            className="grid gap-2.5 mx-auto flex-1 min-h-0 w-full max-w-[95%] items-center content-start"
                            style={{
                              gridTemplateColumns: `repeat(${gridConfig.cols}, minmax(0,1fr))`,
                              gridTemplateRows: `repeat(${gridConfig.rows}, minmax(0,1fr))`,
                            }}
                          >
                            {Array.from({
                              length: gridConfig.rows * gridConfig.cols,
                            }).map((_, i) => {
                              const stuNum = extractNumSafely(seats[i]);
                              const stu =
                                stuNum !== null
                                  ? mockStudents.find(
                                      (s) => Number(s.number) === stuNum
                                    )
                                  : null;
                              if (disabledSeats.includes(i))
                                return (
                                  <div
                                    key={i}
                                    className="w-full h-full min-h-[40px] flex items-center justify-center bg-slate-200 opacity-50 rounded-xl border-2 border-slate-300"
                                  ></div>
                                );
                              if (!stu)
                                return (
                                  <div
                                    key={i}
                                    className="w-full h-full min-h-[40px] flex items-center justify-center bg-white border-2 border-dashed border-slate-300 rounded-xl text-slate-300 text-[10px] font-bold shadow-sm"
                                  >
                                    空位
                                  </div>
                                );
                              return (
                                <div
                                  key={i}
                                  className={`w-full h-full min-h-[40px] flex items-center justify-center flex-col rounded-xl shadow-sm border-[3px] bg-white ${
                                    stu.gender === 'M'
                                      ? 'border-blue-200 bg-blue-50/40'
                                      : 'border-pink-200 bg-pink-50/40'
                                  }`}
                                >
                                  <span className="text-[12px] font-black text-slate-500 mb-0.5">
                                    {stu.number}
                                  </span>
                                  <span className="text-[15px] font-black text-slate-900 tracking-widest">
                                    {stu.name}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>

                      {/* 右側：幹部與小老師 (佔 50%) */}
                      <div className="w-[50%] flex flex-col gap-4 h-full min-h-0">
                        {/* 班級幹部區塊 */}
                        <div className="flex-1 flex flex-col overflow-hidden min-h-0">
                          <h2 className="shrink-0 text-xl font-black border-l-[6px] border-indigo-600 pl-3 mb-2 text-indigo-900 tracking-widest bg-indigo-50 py-1 rounded-r-lg">
                            <Users className="inline mr-2 w-5 h-5" /> 班級幹部
                          </h2>
                          <div className="border-[3px] border-indigo-900 rounded-xl overflow-hidden flex-1 flex flex-col bg-white min-h-0">
                            <div className="grid grid-cols-2 divide-x-[3px] divide-indigo-900 flex-1 min-h-0">
                              {cadresCols.map((colGroup, colIdx) => (
                                <div
                                  key={colIdx}
                                  className="flex flex-col divide-y-[2px] divide-indigo-900 min-h-0"
                                >
                                  {colGroup.map((c) => (
                                    <div
                                      key={c.id}
                                      className="flex flex-1 min-h-0 items-stretch overflow-hidden"
                                    >
                                      <div className="w-20 bg-indigo-100 font-black text-indigo-900 flex items-center justify-center text-[10px] px-1 border-r-[2px] border-indigo-900 tracking-wider text-center leading-tight shrink-0">
                                        {c.name}
                                      </div>
                                      <div className="flex-1 flex items-center px-1.5 py-0.5 font-bold text-slate-800 text-[10px] overflow-hidden">
                                        <div className="truncate w-full text-center">
                                          {c.assignees.length === 0 ? (
                                            <span className="text-slate-400">
                                              (未指派)
                                            </span>
                                          ) : (
                                            c.assignees
                                              .map((val) => {
                                                const stu = getSafeStudent(
                                                  val,
                                                  mockStudents
                                                );
                                                return stu
                                                  ? `${stu.number}號 ${stu.name}`
                                                  : '';
                                              })
                                              .filter(Boolean)
                                              .join('、 ')
                                          )}
                                        </div>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>

                        {/* 各科小老師區塊 */}
                        <div className="flex-1 flex flex-col overflow-hidden min-h-0">
                          <h2 className="shrink-0 text-xl font-black border-l-[6px] border-teal-600 pl-3 mb-2 text-teal-900 tracking-widest bg-teal-50 py-1 rounded-r-lg">
                            <BookOpen className="inline mr-2 w-5 h-5" />{' '}
                            各科小老師
                          </h2>
                          <div className="border-[3px] border-teal-900 rounded-xl overflow-hidden flex-1 flex flex-col bg-white min-h-0">
                            <div className="grid grid-cols-2 divide-x-[3px] divide-teal-900 flex-1 min-h-0">
                              {repsCols.map((colGroup, colIdx) => (
                                <div
                                  key={colIdx}
                                  className="flex flex-col divide-y-[2px] divide-teal-900 min-h-0"
                                >
                                  {colGroup.map((c) => (
                                    <div
                                      key={c.id}
                                      className="flex flex-1 min-h-0 items-stretch overflow-hidden"
                                    >
                                      <div className="w-20 bg-teal-100 font-black text-teal-900 flex items-center justify-center text-[10px] px-1 border-r-[2px] border-teal-900 tracking-wider text-center leading-tight shrink-0">
                                        {c.name}
                                      </div>
                                      <div className="flex-1 flex items-center px-1.5 py-0.5 font-bold text-slate-800 text-[10px] overflow-hidden">
                                        <div className="truncate w-full text-center">
                                          {c.assignees.length === 0 ? (
                                            <span className="text-slate-400">
                                              (未指派)
                                            </span>
                                          ) : (
                                            c.assignees
                                              .map((val) => {
                                                const stu = getSafeStudent(
                                                  val,
                                                  mockStudents
                                                );
                                                return stu
                                                  ? `${stu.number}號 ${stu.name}`
                                                  : '';
                                              })
                                              .filter(Boolean)
                                              .join('、 ')
                                          )}
                                        </div>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                    <div className="absolute bottom-2 right-4 text-[10px] font-black text-slate-400 tracking-widest">
                      製表日期：{printDate}
                    </div>
                  </div>

                  {/* 第 2 頁：掃地工作 */}
                  <div
                    className={`print-page bg-white w-full max-w-[1100px] relative font-sans flex flex-col ${
                      layoutPrintType === 'roles' ? 'print-hidden no-print' : ''
                    }`}
                  >
                    <h1 className="shrink-0 text-center text-4xl font-black border-b-[5px] border-green-900 pb-4 mb-6 tracking-widest text-green-900 drop-shadow-sm flex items-center justify-center mt-6">
                      <RefreshCw className="w-8 h-8 mr-4" /> {currentSemester}{' '}
                      {currentClass} 掃地工作分配表
                    </h1>

                    {/* 置頂：衛生股長 */}
                    <div className="shrink-0 flex justify-center gap-8 mb-6">
                      <div className="bg-green-50 border-4 border-green-700 p-3 rounded-2xl shadow-sm text-center min-w-[250px]">
                        <div className="text-green-800 font-black text-base mb-1 tracking-widest">
                          正衛生股長
                        </div>
                        <div className="text-xl font-black text-slate-800">
                          {roles
                            .find((r) => r.name === '正衛生股長')
                            ?.assignees.map((val) => {
                              const stu = getSafeStudent(val, mockStudents);
                              return stu ? `${stu.number}號 ${stu.name}` : '';
                            })
                            .filter(Boolean)
                            .join('、 ') || '尚未指派'}
                        </div>
                      </div>
                      <div className="bg-green-50 border-4 border-green-700 p-3 rounded-2xl shadow-sm text-center min-w-[250px]">
                        <div className="text-green-800 font-black text-base mb-1 tracking-widest">
                          副衛生股長
                        </div>
                        <div className="text-xl font-black text-slate-800">
                          {roles
                            .find((r) => r.name === '副衛生股長')
                            ?.assignees.map((val) => {
                              const stu = getSafeStudent(val, mockStudents);
                              return stu ? `${stu.number}號 ${stu.name}` : '';
                            })
                            .filter(Boolean)
                            .join('、 ') || '尚未指派'}
                        </div>
                      </div>
                    </div>

                    {/* 掃地名單列表 */}
                    <div className="flex-1 flex flex-col gap-6 overflow-hidden min-h-0">
                      <div className="grid grid-cols-2 gap-6 flex-1 min-h-0">
                        {/* 內掃 */}
                        <div className="flex flex-col h-full border-4 border-emerald-800 rounded-2xl overflow-hidden bg-white min-h-0">
                          <h2 className="shrink-0 text-2xl font-black text-center bg-emerald-800 text-white py-2 tracking-widest">
                            內掃區
                          </h2>
                          <div className="flex flex-col divide-y-4 divide-emerald-800 flex-1 overflow-hidden min-h-0">
                            {sweeps
                              .filter((s) => s.type === '內掃')
                              .map((s) => (
                                <div
                                  key={s.id}
                                  className="flex flex-1 items-stretch min-h-0 overflow-hidden"
                                >
                                  <div className="w-1/3 bg-emerald-100 flex items-center justify-center p-2 border-r-4 border-emerald-800 font-black text-emerald-900 text-lg text-center leading-snug">
                                    {s.name}
                                  </div>
                                  <div className="w-2/3 p-3 flex flex-wrap items-center content-center gap-2 bg-white overflow-hidden">
                                    {s.assignees.length === 0 && (
                                      <span className="text-slate-400 font-bold">
                                        尚未指派
                                      </span>
                                    )}
                                    {s.assignees.map((val, idx) => {
                                      const stu = getSafeStudent(
                                        val,
                                        mockStudents
                                      );
                                      if (!stu) return null;
                                      return (
                                        <span
                                          key={idx}
                                          className="bg-emerald-50 border-2 border-emerald-300 text-emerald-900 font-black text-sm px-2 py-1 rounded-lg shadow-sm whitespace-nowrap"
                                        >
                                          {stu.number}號 {stu.name}
                                        </span>
                                      );
                                    })}
                                  </div>
                                </div>
                              ))}
                          </div>
                        </div>

                        {/* 外掃 */}
                        <div className="flex flex-col h-full border-4 border-teal-800 rounded-2xl overflow-hidden bg-white min-h-0">
                          <h2 className="shrink-0 text-2xl font-black text-center bg-teal-800 text-white py-2 tracking-widest">
                            外掃區
                          </h2>
                          <div className="flex flex-col divide-y-4 divide-teal-800 flex-1 overflow-hidden min-h-0">
                            {sweeps
                              .filter((s) => s.type === '外掃')
                              .map((s) => (
                                <div
                                  key={s.id}
                                  className="flex flex-1 items-stretch min-h-0 overflow-hidden"
                                >
                                  <div className="w-1/3 bg-teal-100 flex items-center justify-center p-2 border-r-4 border-teal-800 font-black text-teal-900 text-lg text-center leading-snug">
                                    {s.name}
                                  </div>
                                  <div className="w-2/3 p-3 flex flex-wrap items-center content-center gap-2 bg-white overflow-hidden">
                                    {s.assignees.length === 0 && (
                                      <span className="text-slate-400 font-bold">
                                        尚未指派
                                      </span>
                                    )}
                                    {s.assignees.map((val, idx) => {
                                      const stu = getSafeStudent(
                                        val,
                                        mockStudents
                                      );
                                      if (!stu) return null;
                                      return (
                                        <span
                                          key={idx}
                                          className="bg-teal-50 border-2 border-teal-300 text-teal-900 font-black text-sm px-2 py-1 rounded-lg shadow-sm whitespace-nowrap"
                                        >
                                          {stu.number}號 {stu.name}
                                        </span>
                                      );
                                    })}
                                  </div>
                                </div>
                              ))}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="absolute bottom-2 right-4 text-[10px] font-black text-slate-400 tracking-widest">
                      製表日期：{printDate}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}
      </main>
    </div>
  );
}
