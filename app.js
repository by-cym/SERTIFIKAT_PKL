const STORAGE_STUDENTS_KEY = 'epkl_students_v1';
const STORAGE_SETTINGS_KEY = 'epkl_settings_v3';
const STORAGE_GS_KEY = 'epkl_gs_config_v1';
const ADMIN_SESSION_KEY = 'epkl_admin_auth_v1';

const DEFAULT_NARASI_TEMPLATE =
  'Siswa pada {sekolah} Kompetensi Keahlian {jurusan} telah melaksanakan Praktik Kerja Lapangan di {perusahaan} mulai tanggal {tgl_mulai} sampai dengan {tgl_selesai} dengan hasil:';

let students = [];
let portalStudent = null;
let isStudentPortalLocked = false;
let currentShareUrl = '';
let activeSignatureTarget = 'kepsek';

let settings = {
  instansi: 'YAYASAN PENDIDIKAN SANTANA • DINAS PENDIDIKAN',
  schoolName: 'SMK Santana 2 Cibatu - Garut',
  schoolAddress: 'Jl. Raya Cibatu - Garut, Kab. Garut, Jawa Barat',
  certPrefix: '421.5/',
  appUrl: '',
  tglMulaiPKL: '2026-06-01',
  tglSelesaiPKL: '2026-09-30',
  certNarasiTemplate: DEFAULT_NARASI_TEMPLATE,
  cityDate: 'Garut, 01 Desember 2026',
  kepsekName: 'Drs. H. Ahmad Fauzi, M.Pd',
  kepsekNip: 'NIP. 19700101 199802 1 001',
  signer2Role: 'Ketua Pokja PKL',
  signer2Name: 'Budi Santoso, S.Kom',
  signer2Nip: 'NIP. 19850512 201001 1 008',
  logoBase64: '',
  ttdKepsekBase64: '',
  ttdSigner2Base64: '',
  ttdHeight: 58,
  weightIndustri: 40,
  weightLaporan: 30,
  weightSidang: 30,
  minSangatBaik: 90,
  minBaik: 80,
  minCukup: 70,
  adminPassword: 'admin123'
};

let gsConfig = {
  url: '',
  autoSync: false
};

let chartPredikatInstance = null;
let chartJurusanInstance = null;

const SAMPLE_STUDENTS = [
  {
    id: 'std_1001',
    nis: '24251001',
    nama: 'Alya Putri Ramadhani',
    jurusan: 'Rekayasa Perangkat Lunak',
    perusahaan: 'Kantor Desa Wanakerta',
    tglLahir: '2008-04-15',
    tempatLahir: 'Garut',
    disiplin: 94, motivasi: 92, kualitas: 95, inisiatif: 91, perilaku: 96,
    sistematika: 90, bahasa: 92, lampiran: 91, kerapihan: 93,
    sikap: 95, teori: 90, praktik: 94, pendapat: 92
  },
  {
    id: 'std_1002',
    nis: '24251002',
    nama: 'Muhammad Rizky Pratama',
    jurusan: 'Teknik Komputer dan Jaringan',
    perusahaan: 'PT Telkom Indonesia Cibatu',
    tglLahir: '2008-08-22',
    tempatLahir: 'Garut',
    disiplin: 88, motivasi: 86, kualitas: 89, inisiatif: 85, perilaku: 90,
    sistematika: 84, bahasa: 85, lampiran: 86, kerapihan: 87,
    sikap: 89, teori: 85, praktik: 88, pendapat: 86
  },
  {
    id: 'std_1003',
    nis: '24251003',
    nama: 'Nabila Zahra Khairunnisa',
    jurusan: 'Otomatisasi dan Tata Kelola Perkantoran',
    perusahaan: 'Kantor Kecamatan Cibatu',
    tglLahir: '2008-11-03',
    tempatLahir: 'Garut',
    disiplin: 92, motivasi: 90, kualitas: 91, inisiatif: 89, perilaku: 94,
    sistematika: 88, bahasa: 90, lampiran: 89, kerapihan: 92,
    sikap: 93, teori: 89, praktik: 91, pendapat: 90
  }
];

// ==================== INITIALIZATION & ACCESS CONTROL ====================
document.addEventListener('DOMContentLoaded', () => {
  loadSettingsAndConfig();
  initSignatureCanvasEvents();
  window.addEventListener('resize', adjustCertificatePreviewScale);

  // 1. Cek apakah dibuka lewat scan QR Code siswa (?c=... atau ?nis=...)
  const isQRView = checkIncomingQRLink();
  if (isQRView) {
    lucide.createIcons();
    return;
  }

  // 2. Bukan tautan QR Siswa -> Cek sesi Admin
  document.getElementById('login-school-label').textContent = settings.schoolName;
  if (sessionStorage.getItem(ADMIN_SESSION_KEY) === 'authenticated') {
    unlockAdminWorkspace();
  } else {
    lucide.createIcons();
  }
});

function loadSettingsAndConfig() {
  const savedSettings = localStorage.getItem(STORAGE_SETTINGS_KEY);
  if (savedSettings) {
    try { settings = { ...settings, ...JSON.parse(savedSettings) }; } catch (e) {}
  }

  if (!settings.appUrl && window.location.protocol.startsWith('http')) {
    settings.appUrl = window.location.origin + window.location.pathname;
  }

  const savedGS = localStorage.getItem(STORAGE_GS_KEY);
  if (savedGS) {
    try { gsConfig = { ...gsConfig, ...JSON.parse(savedGS) }; } catch (e) {}
  }
}

function loadStudentsFromLocalStorage() {
  const savedStudents = localStorage.getItem(STORAGE_STUDENTS_KEY);
  if (savedStudents) {
    try { students = JSON.parse(savedStudents); } catch (e) { students = [...SAMPLE_STUDENTS]; }
  } else {
    students = [...SAMPLE_STUDENTS];
  }
}

function handleAdminLogin(e) {
  e.preventDefault();
  if (isStudentPortalLocked) return;

  const inputPass = document.getElementById('admin-login-password').value;
  const expectedPass = (settings.adminPassword || 'admin123').trim();
  const errorEl = document.getElementById('admin-login-error');

  if (inputPass === expectedPass) {
    errorEl.classList.add('hidden');
    sessionStorage.setItem(ADMIN_SESSION_KEY, 'authenticated');
    unlockAdminWorkspace();
    showToast('Berhasil masuk ke halaman Admin.', 'success');
  } else {
    errorEl.classList.remove('hidden');
    document.getElementById('admin-login-password').focus();
  }
}

function toggleLoginPasswordVisibility() {
  const input = document.getElementById('admin-login-password');
  input.type = input.type === 'password' ? 'text' : 'password';
}

function logoutAdmin() {
  sessionStorage.removeItem(ADMIN_SESSION_KEY);
  window.location.reload();
}

function unlockAdminWorkspace() {
  const loginScreen = document.getElementById('admin-login-screen');
  if (loginScreen) loginScreen.classList.add('hidden');

  loadStudentsFromLocalStorage();
  recalculateAllStudents();
  populateSettingsForm();
  populateGSForm();
  syncSignatureManagerUI();
  refreshAllUI();
  lucide.createIcons();

  if (gsConfig.url && gsConfig.autoSync) {
    pullFromGoogleSheets(false);
  }
}

function persistStudents(triggerSync = true) {
  if (isStudentPortalLocked) return;
  localStorage.setItem(STORAGE_STUDENTS_KEY, JSON.stringify(students));
  refreshAllUI();
  if (triggerSync && gsConfig.url && gsConfig.autoSync) {
    pushToGoogleSheets(false);
  }
}

// ==================== QR CODE ENGINE (COMPACT & ANTI-OVERFLOW) ====================
function getBaseAppUrl() {
  let base = (settings.appUrl || '').trim();
  if (!base) {
    base = window.location.origin !== 'null'
      ? (window.location.origin + window.location.pathname)
      : window.location.href.split('?')[0].split('#')[0];
  }
  return base;
}

function encodeCertToken(s, fullCertNo) {
  const scores = [
    s.disiplin, s.motivasi, s.kualitas, s.inisiatif, s.perilaku,
    s.sistematika, s.bahasa, s.lampiran, s.kerapihan,
    s.sikap, s.teori, s.praktik, s.pendapat
  ].join(',');

  const packed = [
    settings.schoolName,
    fullCertNo,
    s.nis,
    s.nama,
    s.jurusan,
    s.perusahaan,
    s.tglLahir,
    s.tempatLahir,
    settings.tglMulaiPKL,
    settings.tglSelesaiPKL,
    scores,
    s.rataIndustri,
    s.rataLaporan,
    s.rataSidang,
    s.nilaiAkhir,
    s.hasil
  ].join('|');

  const bytes = new TextEncoder().encode(packed);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeCertToken(token) {
  try {
    let base64 = token.replace(/-/g, '+').replace(/_/g, '/');
    while (base64.length % 4) base64 += '=';
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    const decodedText = new TextDecoder().decode(bytes);

    // Format baru (pipe-delimited ringkas)
    if (!decodedText.startsWith('{')) {
      const p = decodedText.split('|');
      if (p.length >= 16) {
        const sc = (p[10] || '').split(',').map(Number);
        return {
          schoolOverride: p[0] || '',
          certNoOverride: p[1] || '',
          tglMulaiOverride: p[8] || '',
          tglSelesaiOverride: p[9] || '',
          student: {
            id: 'qr_' + (p[2] || '0'),
            nis: p[2] || '-',
            nama: p[3] || '-',
            jurusan: p[4] || '-',
            perusahaan: p[5] || '-',
            tglLahir: p[6] || '',
            tempatLahir: p[7] || '-',
            disiplin: sc[0] || 0,
            motivasi: sc[1] || 0,
            kualitas: sc[2] || 0,
            inisiatif: sc[3] || 0,
            perilaku: sc[4] || 0,
            sistematika: sc[5] || 0,
            bahasa: sc[6] || 0,
            lampiran: sc[7] || 0,
            kerapihan: sc[8] || 0,
            sikap: sc[9] || 0,
            teori: sc[10] || 0,
            praktik: sc[11] || 0,
            pendapat: sc[12] || 0,
            rataIndustri: Number(p[11]) || 0,
            rataLaporan: Number(p[12]) || 0,
            rataSidang: Number(p[13]) || 0,
            nilaiAkhir: Number(p[14]) || 0,
            hasil: p[15] || '-'
          }
        };
      }
    }

    // Kompatibilitas format lama (JSON)
    const d = JSON.parse(decodedText);
    const sc = d.sc || [];
    return {
      certNoOverride: d.no || '',
      schoolOverride: d.sn || '',
      tglMulaiOverride: d.tm || '',
      tglSelesaiOverride: d.ts || '',
      student: {
        id: 'qr_' + (d.i || '0'),
        nis: d.i || '-',
        nama: d.n || '-',
        jurusan: d.j || '-',
        perusahaan: d.p || '-',
        tglLahir: d.tl || '',
        tempatLahir: d.tp || '-',
        disiplin: sc[0] || 0,
        motivasi: sc[1] || 0,
        kualitas: sc[2] || 0,
        inisiatif: sc[3] || 0,
        perilaku: sc[4] || 0,
        sistematika: sc[5] || 0,
        bahasa: sc[6] || 0,
        lampiran: sc[7] || 0,
        kerapihan: sc[8] || 0,
        sikap: sc[9] || 0,
        teori: sc[10] || 0,
        praktik: sc[11] || 0,
        pendapat: sc[12] || 0,
        rataIndustri: Number(d.ri) || 0,
        rataLaporan: Number(d.rl) || 0,
        rataSidang: Number(d.rs) || 0,
        nilaiAkhir: Number(d.na) || 0,
        hasil: d.hs || '-'
      }
    };
  } catch (e) {
    return null;
  }
}

function getStudentCertShareURL(s, idx) {
  const nomorUrut = String((idx >= 0 ? idx : 0) + 1).padStart(3, '0');
  const fullCertNo = `${settings.certPrefix}${nomorUrut}/PKL/${new Date().getFullYear()}`;
  const token = encodeCertToken(s, fullCertNo);
  const base = getBaseAppUrl();
  const sep = base.includes('?') ? '&' : '?';
  return `${base}${sep}c=${token}`;
}

function renderCrispQRCode(containerEl, urlText, fallbackShortUrl) {
  containerEl.innerHTML = '';
  const tempHost = document.createElement('div');
  try {
    new QRCode(tempHost, {
      text: urlText,
      width: 240,
      height: 240,
      colorDark: '#0f172a',
      colorLight: '#ffffff',
      correctLevel: QRCode.CorrectLevel.L
    });
  } catch (err) {
    tempHost.innerHTML = '';
    new QRCode(tempHost, {
      text: fallbackShortUrl,
      width: 240,
      height: 240,
      colorDark: '#0f172a',
      colorLight: '#ffffff',
      correctLevel: QRCode.CorrectLevel.L
    });
  }

  const canvas = tempHost.querySelector('canvas');
  if (canvas) {
    const img = document.createElement('img');
    img.src = canvas.toDataURL('image/png');
    img.alt = 'QR Code Sertifikat';
    img.style.width = '92px';
    img.style.height = '92px';
    img.style.display = 'block';
    containerEl.appendChild(img);
  } else {
    containerEl.appendChild(tempHost);
  }
}

function checkIncomingQRLink() {
  const params = new URLSearchParams(window.location.search);
  const token = params.get('c');
  const nisParam = params.get('nis');

  if (token) {
    const decoded = decodeCertToken(token);
    if (decoded && decoded.student) {
      if (decoded.schoolOverride) settings.schoolName = decoded.schoolOverride;
      if (decoded.tglMulaiOverride) settings.tglMulaiPKL = decoded.tglMulaiOverride;
      if (decoded.tglSelesaiOverride) settings.tglSelesaiPKL = decoded.tglSelesaiOverride;
      portalStudent = decoded.student;
      enterLockedStudentPortalMode(decoded.student, decoded.certNoOverride);
      return true;
    }
  }

  if (nisParam) {
    loadStudentsFromLocalStorage();
    const found = students.find(st => st.nis === nisParam);
    if (found) {
      portalStudent = found;
      enterLockedStudentPortalMode(found);
      return true;
    }
  }
  return false;
}

function enterLockedStudentPortalMode(studentObj, certNoOverride = '') {
  isStudentPortalLocked = true;
  students = [];

  const adminElementsToRemove = [
    'admin-login-screen',
    'sidebar',
    'sidebar-backdrop',
    'admin-topbar',
    'cert-admin-controls',
    'tab-dashboard',
    'tab-nilai',
    'tab-sheets',
    'tab-pengaturan',
    'student-modal',
    'signature-pad-modal',
    'assessment-format-modal'
  ];
  adminElementsToRemove.forEach(id => {
    const el = document.getElementById(id);
    if (el) el.remove();
  });

  const portalBar = document.getElementById('student-portal-bar');
  portalBar.classList.remove('hidden');
  portalBar.classList.add('flex');
  document.getElementById('portal-school-subtitle').textContent = `${settings.schoolName} • ${studentObj.nama} (${studentObj.nis})`;

  document.getElementById('tab-sertifikat').classList.remove('hidden');

  renderCertificateObject(studentObj, 0, certNoOverride);
  setTimeout(adjustCertificatePreviewScale, 30);
}

function copyStudentCertLink() {
  if (isStudentPortalLocked) return;
  const select = document.getElementById('cert-student-select');
  const idx = students.findIndex(item => item.id === select.value);
  if (idx === -1) return;
  const link = getStudentCertShareURL(students[idx], idx);
  navigator.clipboard.writeText(link).then(() => {
    showToast('Tautan sertifikat QR siswa berhasil disalin!', 'success');
  }).catch(() => {
    prompt('Salin tautan sertifikat siswa berikut:', link);
  });
}

function testStudentCertLink() {
  if (isStudentPortalLocked) return;
  const select = document.getElementById('cert-student-select');
  const idx = students.findIndex(item => item.id === select.value);
  if (idx === -1) return;
  const link = getStudentCertShareURL(students[idx], idx);
  window.open(link, '_blank', 'noopener');
}

// ==================== DIGITAL SIGNATURE (UPLOAD & CANVAS PAD) ====================
function toggleSignaturePanel() {
  const panel = document.getElementById('cert-signature-panel');
  if (!panel) return;
  panel.classList.toggle('hidden');
  syncSignatureManagerUI();
  lucide.createIcons();
}

function syncSignatureManagerUI() {
  const prevKepsek = document.getElementById('preview-ttd-kepsek');
  const emptyKepsek = document.getElementById('empty-ttd-kepsek');
  if (prevKepsek && emptyKepsek) {
    if (settings.ttdKepsekBase64) {
      prevKepsek.src = settings.ttdKepsekBase64;
      prevKepsek.classList.remove('hidden');
      emptyKepsek.classList.add('hidden');
    } else {
      prevKepsek.classList.add('hidden');
      emptyKepsek.classList.remove('hidden');
    }
  }

  const prevSigner2 = document.getElementById('preview-ttd-signer2');
  const emptySigner2 = document.getElementById('empty-ttd-signer2');
  if (prevSigner2 && emptySigner2) {
    if (settings.ttdSigner2Base64) {
      prevSigner2.src = settings.ttdSigner2Base64;
      prevSigner2.classList.remove('hidden');
      emptySigner2.classList.add('hidden');
    } else {
      prevSigner2.classList.add('hidden');
      emptySigner2.classList.remove('hidden');
    }
  }

  const lblKepsek = document.getElementById('ttd-label-kepsek');
  if (lblKepsek) lblKepsek.textContent = settings.kepsekName;

  const roleSigner2 = document.getElementById('ttd-role-signer2');
  if (roleSigner2) roleSigner2.textContent = `2. ${settings.signer2Role}`;

  const lblSigner2 = document.getElementById('ttd-label-signer2');
  if (lblSigner2) lblSigner2.textContent = settings.signer2Name;

  const sizeRange = document.getElementById('ttd-size-range');
  const sizeLabel = document.getElementById('ttd-size-label');
  const h = Number(settings.ttdHeight) || 58;
  if (sizeRange) sizeRange.value = h;
  if (sizeLabel) sizeLabel.textContent = `${h}px`;

  applySignaturesToCertificate();
}

function applySignaturesToCertificate() {
  const h = Number(settings.ttdHeight) || 58;
  const kepsekImgs = ['cert-kepsek-ttd-img', 'trans-kepsek-ttd-img'];
  const signer2Imgs = ['cert-signer2-ttd-img', 'trans-signer2-ttd-img'];

  kepsekImgs.forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    if (settings.ttdKepsekBase64) {
      el.src = settings.ttdKepsekBase64;
      el.style.height = `${h}px`;
      el.classList.remove('hidden');
    } else {
      el.src = '';
      el.classList.add('hidden');
    }
  });

  signer2Imgs.forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    if (settings.ttdSigner2Base64) {
      el.src = settings.ttdSigner2Base64;
      el.style.height = `${h}px`;
      el.classList.remove('hidden');
    } else {
      el.src = '';
      el.classList.add('hidden');
    }
  });
}

function updateSignatureSize(val) {
  settings.ttdHeight = Number(val) || 58;
  const sizeLabel = document.getElementById('ttd-size-label');
  if (sizeLabel) sizeLabel.textContent = `${settings.ttdHeight}px`;
  localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
  applySignaturesToCertificate();
}

function handleSignatureUpload(e, target) {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function (evt) {
    const img = new Image();
    img.onload = function () {
      // Konversi latar belakang putih kertas menjadi transparan otomatis
      const canvas = document.createElement('canvas');
      const maxW = 480;
      const scale = img.width > maxW ? (maxW / img.width) : 1;
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);

      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = imgData.data;
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        if (r > 228 && g > 228 && b > 228) {
          data[i + 3] = 0;
        }
      }
      ctx.putImageData(imgData, 0, 0);

      const cleanBase64 = canvas.toDataURL('image/png');
      if (target === 'kepsek') {
        settings.ttdKepsekBase64 = cleanBase64;
      } else {
        settings.ttdSigner2Base64 = cleanBase64;
      }

      localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
      syncSignatureManagerUI();
      showToast('Tanda tangan berhasil diunggah & diterapkan ke sertifikat.', 'success');
    };
    img.src = evt.target.result;
  };
  reader.readAsDataURL(file);
  e.target.value = '';
}

function clearSignature(target) {
  if (target === 'kepsek') {
    settings.ttdKepsekBase64 = '';
  } else {
    settings.ttdSigner2Base64 = '';
  }
  localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
  syncSignatureManagerUI();
  showToast('Tanda tangan dihapus.', 'info');
}

function openSignaturePad(target) {
  activeSignatureTarget = target;
  const title = document.getElementById('sig-pad-title');
  if (title) {
    title.textContent = target === 'kepsek'
      ? `Gambar Tanda Tangan — Kepala Sekolah (${settings.kepsekName})`
      : `Gambar Tanda Tangan — ${settings.signer2Role} (${settings.signer2Name})`;
  }
  clearSignatureCanvas();
  const modal = document.getElementById('signature-pad-modal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  lucide.createIcons();
}

function closeSignaturePad() {
  const modal = document.getElementById('signature-pad-modal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function initSignatureCanvasEvents() {
  const canvas = document.getElementById('signature-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  let drawing = false;

  const getPos = (evt) => {
    const rect = canvas.getBoundingClientRect();
    const clientX = evt.touches ? evt.touches[0].clientX : evt.clientX;
    const clientY = evt.touches ? evt.touches[0].clientY : evt.clientY;
    return {
      x: (clientX - rect.left) * (canvas.width / rect.width),
      y: (clientY - rect.top) * (canvas.height / rect.height)
    };
  };

  const startDraw = (evt) => {
    evt.preventDefault();
    drawing = true;
    const pos = getPos(evt);
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0f172a';
  };

  const moveDraw = (evt) => {
    if (!drawing) return;
    evt.preventDefault();
    const pos = getPos(evt);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
  };

  const endDraw = () => {
    drawing = false;
  };

  canvas.addEventListener('mousedown', startDraw);
  canvas.addEventListener('mousemove', moveDraw);
  window.addEventListener('mouseup', endDraw);

  canvas.addEventListener('touchstart', startDraw, { passive: false });
  canvas.addEventListener('touchmove', moveDraw, { passive: false });
  canvas.addEventListener('touchend', endDraw);
}

function clearSignatureCanvas() {
  const canvas = document.getElementById('signature-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
}

function saveSignatureFromCanvas() {
  const canvas = document.getElementById('signature-canvas');
  if (!canvas) return;
  const dataUrl = canvas.toDataURL('image/png');
  if (activeSignatureTarget === 'kepsek') {
    settings.ttdKepsekBase64 = dataUrl;
  } else {
    settings.ttdSigner2Base64 = dataUrl;
  }
  localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
  syncSignatureManagerUI();
  closeSignaturePad();
  showToast('Tanda tangan digital berhasil disimpan.', 'success');
}

// ==================== FORMAT PENILAIAN DOWNLOADABLE (EXCEL & PDF) ====================
function openAssessmentFormatModal() {
  if (isStudentPortalLocked) return;
  const modal = document.getElementById('assessment-format-modal');
  if (!modal) return;
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  lucide.createIcons();
}

function closeAssessmentFormatModal() {
  const modal = document.getElementById('assessment-format-modal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function downloadAssessmentExcel() {
  if (isStudentPortalLocked) return;

  const wInd = Number(settings.weightIndustri) || 40;
  const wLap = Number(settings.weightLaporan) || 30;
  const wSid = Number(settings.weightSidang) || 30;

  // Sheet 1: Formulir Penilaian Resmi Individu (Siap cetak/isi oleh DU-DI & Penguji)
  const formRows = [
    [settings.instansi.toUpperCase()],
    [settings.schoolName.toUpperCase()],
    [settings.schoolAddress],
    [],
    ['FORMAT LEMBAR PENILAIAN PRAKTIK KERJA LAPANGAN (PKL)'],
    [],
    ['Nama Peserta PKL', ': ...........................................................', '', 'Nama Perusahaan / DU-DI', ': ...........................................................'],
    ['Nomor Induk Siswa (NIS)', ': ...........................................................', '', 'Periode Pelaksanaan', `: ${formatDateID(settings.tglMulaiPKL)} s.d. ${formatDateID(settings.tglSelesaiPKL)}`],
    ['Kompetensi Keahlian', ': ...........................................................', '', 'Nama Pembimbing / Penguji', ': ...........................................................'],
    [],
    ['NO', 'ASPEK & INDIKATOR PENILAIAN', 'SKALA NILAI', 'NILAI ANGKA (0–100)', 'KETERANGAN / CATATAN'],
    ['A', `PENILAIAN INDUSTRI / DU-DI (Bobot ${wInd}%)`, '', '', 'Diisi oleh Pembimbing Industri / DU-DI'],
    [1, 'Disiplin kerja', '0 – 100', '', ''],
    [2, 'Kemajuan dan motivasi kerja', '0 – 100', '', ''],
    [3, 'Kualitas kerja', '0 – 100', '', ''],
    [4, 'Inisiatif dan keaktifan kerja', '0 – 100', '', ''],
    [5, 'Perilaku / Etika kerja', '0 – 100', '', ''],
    ['', 'RATA-RATA NILAI INDUSTRI (A)', '', { f: 'IFERROR(AVERAGE(D13:D17),0)' }, ''],
    [],
    ['B', `PENILAIAN LAPORAN PKL (Bobot ${wLap}%)`, '', '', 'Diisi oleh Guru Pembimbing Laporan'],
    [1, 'Sistematika penulisan laporan', '0 – 100', '', ''],
    [2, 'Penggunaan bahasa Indonesia yang baik dan benar', '0 – 100', '', ''],
    [3, 'Kelengkapan lampiran', '0 – 100', '', ''],
    [4, 'Diketik dan dijilid rapi', '0 – 100', '', ''],
    ['', 'RATA-RATA NILAI LAPORAN (B)', '', { f: 'IFERROR(AVERAGE(D21:D24),0)' }, ''],
    [],
    ['C', `PENILAIAN SIDANG / UJIAN PKL (Bobot ${wSid}%)`, '', '', 'Diisi oleh Tim Penguji Sidang PKL'],
    [1, 'Sikap saat presentasi / ujian', '0 – 100', '', ''],
    [2, 'Penguasaan teori kejuruan', '0 – 100', '', ''],
    [3, 'Penguasaan praktik kerja', '0 – 100', '', ''],
    [4, 'Kemampuan mengemukakan pendapat', '0 – 100', '', ''],
    ['', 'RATA-RATA NILAI SIDANG (C)', '', { f: 'IFERROR(AVERAGE(D28:D31),0)' }, ''],
    [],
    ['', `NILAI AKHIR PKL = (${wInd}% × A) + (${wLap}% × B) + (${wSid}% × C)`, '', { f: `ROUND((D18*${wInd / 100})+(D25*${wLap / 100})+(D32*${wSid / 100}),2)` }, ''],
    ['', 'PREDIKAT KELULUSAN', '', { f: `IF(D34=0,"-",IF(D34>=${settings.minSangatBaik},"Sangat Baik",IF(D34>=${settings.minBaik},"Baik",IF(D34>=${settings.minCukup},"Cukup","Kurang"))))` }, `SB ≥ ${settings.minSangatBaik} | B ≥ ${settings.minBaik} | C ≥ ${settings.minCukup}`],
    [],
    ['Mengetahui,', '', '', settings.cityDate, ''],
    ['Pembimbing Industri / DU-DI,', '', '', 'Penguji Sidang / Guru Pembimbing,', ''],
    [],
    [],
    ['( ................................................ )', '', '', '( ................................................ )', '']
  ];

  const wsForm = XLSX.utils.aoa_to_sheet(formRows);
  wsForm['!cols'] = [
    { wch: 6 },
    { wch: 46 },
    { wch: 15 },
    { wch: 22 },
    { wch: 34 }
  ];

  // Sheet 2: Rekap Kolektif 25 Kolom (Bisa langsung di-import ke E-PKL Pro)
  const collectiveSample = [
    1, '', '', '', '', '2008-01-01', 'Garut',
    '', '', '', '', '', { f: 'IFERROR(AVERAGE(H2:L2),0)' },
    '', '', '', '', { f: 'IFERROR(AVERAGE(N2:Q2),0)' },
    '', '', '', '', { f: 'IFERROR(AVERAGE(S2:V2),0)' },
    { f: `ROUND((M2*${wInd / 100})+(R2*${wLap / 100})+(W2*${wSid / 100}),2)` },
    { f: `IF(X2=0,"",IF(X2>=${settings.minSangatBaik},"Sangat Baik",IF(X2>=${settings.minBaik},"Baik",IF(X2>=${settings.minCukup},"Cukup","Kurang"))))` }
  ];
  const wsCollective = XLSX.utils.aoa_to_sheet([EXCEL_HEADERS_25, collectiveSample]);

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, wsForm, 'Form_Penilaian_Individu');
  XLSX.utils.book_append_sheet(wb, wsCollective, 'Rekap_Kolektif_25_Kolom');

  const safeSchool = settings.schoolName.replace(/[^a-zA-Z0-9]+/g, '_');
  XLSX.writeFile(wb, `Format_Penilaian_PKL_${safeSchool}.xlsx`);
  showToast('Format Penilaian Excel berhasil diunduh.', 'success');
}

async function downloadAssessmentPDF() {
  if (isStudentPortalLocked) return;

  const btn = document.getElementById('btn-download-rubric-pdf');
  const origHTML = btn ? btn.innerHTML : '';
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = `<span>Membuat PDF...</span>`;
  }

  const wInd = Number(settings.weightIndustri) || 40;
  const wLap = Number(settings.weightLaporan) || 30;
  const wSid = Number(settings.weightSidang) || 30;

  const stage = document.createElement('div');
  stage.style.position = 'fixed';
  stage.style.left = '-9999px';
  stage.style.top = '0';
  stage.style.width = '794px';
  stage.style.background = '#ffffff';
  stage.style.color = '#0f172a';
  stage.style.fontFamily = "'Plus Jakarta Sans', Arial, sans-serif";

  stage.innerHTML = `
    <div id="rubric-a4-sheet" style="width:794px;min-height:1123px;padding:38px 44px;background:#ffffff;color:#0f172a;box-sizing:border-box;">
      <div style="border-bottom:2.5px solid #1e3a8a;padding-bottom:10px;margin-bottom:14px;text-align:center;">
        <div style="font-size:11px;font-weight:700;letter-spacing:1.5px;color:#475569;text-transform:uppercase;">${escapeHtml(settings.instansi)}</div>
        <div style="font-size:19px;font-weight:800;color:#172554;text-transform:uppercase;margin-top:2px;">${escapeHtml(settings.schoolName)}</div>
        <div style="font-size:11px;color:#475569;margin-top:2px;">${escapeHtml(settings.schoolAddress)}</div>
      </div>

      <div style="text-align:center;margin-bottom:14px;">
        <div style="font-size:15px;font-weight:800;color:#0f172a;text-decoration:underline;letter-spacing:0.4px;">FORMAT LEMBAR PENILAIAN PRAKTIK KERJA LAPANGAN (PKL)</div>
        <div style="font-size:11.5px;color:#475569;margin-top:3px;">Periode Pelaksanaan: <strong>${escapeHtml(formatDateID(settings.tglMulaiPKL))}</strong> s.d. <strong>${escapeHtml(formatDateID(settings.tglSelesaiPKL))}</strong></div>
      </div>

      <table style="width:100%;border-collapse:collapse;font-size:11.5px;margin-bottom:14px;background:#f8fafc;border:1px solid #cbd5e1;">
        <tr>
          <td style="padding:6px 10px;width:23%;font-weight:600;color:#475569;">Nama Siswa</td>
          <td style="padding:6px 10px;width:29%;">: ...........................................</td>
          <td style="padding:6px 10px;width:21%;font-weight:600;color:#475569;">Tempat PKL (DU/DI)</td>
          <td style="padding:6px 10px;width:27%;">: .......................................</td>
        </tr>
        <tr>
          <td style="padding:6px 10px;font-weight:600;color:#475569;">NIS</td>
          <td style="padding:6px 10px;">: ...........................................</td>
          <td style="padding:6px 10px;font-weight:600;color:#475569;">Tempat, Tgl Lahir</td>
          <td style="padding:6px 10px;">: .......................................</td>
        </tr>
        <tr>
          <td style="padding:6px 10px;font-weight:600;color:#475569;">Kompetensi Keahlian</td>
          <td style="padding:6px 10px;">: ...........................................</td>
          <td style="padding:6px 10px;font-weight:600;color:#475569;">Nama Penilai</td>
          <td style="padding:6px 10px;">: .......................................</td>
        </tr>
      </table>

      <!-- ASPEK A -->
      <table style="width:100%;border-collapse:collapse;font-size:11.5px;margin-bottom:11px;">
        <thead>
          <tr style="background:#1e3a8a;color:#ffffff;">
            <th style="border:1px solid #1e3a8a;padding:6px 8px;width:36px;text-align:center;">No</th>
            <th style="border:1px solid #1e3a8a;padding:6px 10px;text-align:left;">A. PENILAIAN INDUSTRI / DU-DI (Bobot ${wInd}%)</th>
            <th style="border:1px solid #1e3a8a;padding:6px 8px;width:95px;text-align:center;">Nilai (0–100)</th>
            <th style="border:1px solid #1e3a8a;padding:6px 10px;width:165px;text-align:center;">Keterangan</th>
          </tr>
        </thead>
        <tbody>
          <tr><td style="border:1px solid #cbd5e1;padding:5px 8px;text-align:center;">1</td><td style="border:1px solid #cbd5e1;padding:5px 10px;">Disiplin kerja</td><td style="border:1px solid #cbd5e1;padding:5px 8px;"></td><td style="border:1px solid #cbd5e1;padding:5px 10px;"></td></tr>
          <tr><td style="border:1px solid #cbd5e1;padding:5px 8px;text-align:center;">2</td><td style="border:1px solid #cbd5e1;padding:5px 10px;">Kemajuan dan motivasi kerja</td><td style="border:1px solid #cbd5e1;padding:5px 8px;"></td><td style="border:1px solid #cbd5e1;padding:5px 10px;"></td></tr>
          <tr><td style="border:1px solid #cbd5e1;padding:5px 8px;text-align:center;">3</td><td style="border:1px solid #cbd5e1;padding:5px 10px;">Kualitas kerja</td><td style="border:1px solid #cbd5e1;padding:5px 8px;"></td><td style="border:1px solid #cbd5e1;padding:5px 10px;"></td></tr>
          <tr><td style="border:1px solid #cbd5e1;padding:5px 8px;text-align:center;">4</td><td style="border:1px solid #cbd5e1;padding:5px 10px;">Inisiatif dan keaktifan kerja</td><td style="border:1px solid #cbd5e1;padding:5px 8px;"></td><td style="border:1px solid #cbd5e1;padding:5px 10px;"></td></tr>
          <tr><td style="border:1px solid #cbd5e1;padding:5px 8px;text-align:center;">5</td><td style="border:1px solid #cbd5e1;padding:5px 10px;">Perilaku</td><td style="border:1px solid #cbd5e1;padding:5px 8px;"></td><td style="border:1px solid #cbd5e1;padding:5px 10px;"></td></tr>
          <tr style="background:#eff6ff;font-weight:700;color:#172554;">
            <td colspan="2" style="border:1px solid #cbd5e1;padding:6px 10px;text-align:right;">Rata-Rata Nilai Industri (A)</td>
            <td style="border:1px solid #cbd5e1;padding:6px 8px;"></td>
            <td style="border:1px solid #cbd5e1;padding:6px 10px;font-size:10px;color:#475569;text-align:center;">Jumlah ÷ 5</td>
          </tr>
        </tbody>
      </table>

      <!-- ASPEK B -->
      <table style="width:100%;border-collapse:collapse;font-size:11.5px;margin-bottom:11px;">
        <thead>
          <tr style="background:#1e3a8a;color:#ffffff;">
            <th style="border:1px solid #1e3a8a;padding:6px 8px;width:36px;text-align:center;">No</th>
            <th style="border:1px solid #1e3a8a;padding:6px 10px;text-align:left;">B. PENILAIAN LAPORAN PKL (Bobot ${wLap}%)</th>
            <th style="border:1px solid #1e3a8a;padding:6px 8px;width:95px;text-align:center;">Nilai (0–100)</th>
            <th style="border:1px solid #1e3a8a;padding:6px 10px;width:165px;text-align:center;">Keterangan</th>
          </tr>
        </thead>
        <tbody>
          <tr><td style="border:1px solid #cbd5e1;padding:5px 8px;text-align:center;">1</td><td style="border:1px solid #cbd5e1;padding:5px 10px;">Sistematika penulisan laporan</td><td style="border:1px solid #cbd5e1;padding:5px 8px;"></td><td style="border:1px solid #cbd5e1;padding:5px 10px;"></td></tr>
          <tr><td style="border:1px solid #cbd5e1;padding:5px 8px;text-align:center;">2</td><td style="border:1px solid #cbd5e1;padding:5px 10px;">Penggunaan bahasa Indonesia yang baik dan benar</td><td style="border:1px solid #cbd5e1;padding:5px 8px;"></td><td style="border:1px solid #cbd5e1;padding:5px 10px;"></td></tr>
          <tr><td style="border:1px solid #cbd5e1;padding:5px 8px;text-align:center;">3</td><td style="border:1px solid #cbd5e1;padding:5px 10px;">Kelengkapan lampiran</td><td style="border:1px solid #cbd5e1;padding:5px 8px;"></td><td style="border:1px solid #cbd5e1;padding:5px 10px;"></td></tr>
          <tr><td style="border:1px solid #cbd5e1;padding:5px 8px;text-align:center;">4</td><td style="border:1px solid #cbd5e1;padding:5px 10px;">Diketik dan dijilid rapi</td><td style="border:1px solid #cbd5e1;padding:5px 8px;"></td><td style="border:1px solid #cbd5e1;padding:5px 10px;"></td></tr>
          <tr style="background:#eff6ff;font-weight:700;color:#172554;">
            <td colspan="2" style="border:1px solid #cbd5e1;padding:6px 10px;text-align:right;">Rata-Rata Nilai Laporan (B)</td>
            <td style="border:1px solid #cbd5e1;padding:6px 8px;"></td>
            <td style="border:1px solid #cbd5e1;padding:6px 10px;font-size:10px;color:#475569;text-align:center;">Jumlah ÷ 4</td>
          </tr>
        </tbody>
      </table>

      <!-- ASPEK C -->
      <table style="width:100%;border-collapse:collapse;font-size:11.5px;margin-bottom:12px;">
        <thead>
          <tr style="background:#1e3a8a;color:#ffffff;">
            <th style="border:1px solid #1e3a8a;padding:6px 8px;width:36px;text-align:center;">No</th>
            <th style="border:1px solid #1e3a8a;padding:6px 10px;text-align:left;">C. PENILAIAN SIDANG / UJIAN PKL (Bobot ${wSid}%)</th>
            <th style="border:1px solid #1e3a8a;padding:6px 8px;width:95px;text-align:center;">Nilai (0–100)</th>
            <th style="border:1px solid #1e3a8a;padding:6px 10px;width:165px;text-align:center;">Keterangan</th>
          </tr>
        </thead>
        <tbody>
          <tr><td style="border:1px solid #cbd5e1;padding:5px 8px;text-align:center;">1</td><td style="border:1px solid #cbd5e1;padding:5px 10px;">Sikap</td><td style="border:1px solid #cbd5e1;padding:5px 8px;"></td><td style="border:1px solid #cbd5e1;padding:5px 10px;"></td></tr>
          <tr><td style="border:1px solid #cbd5e1;padding:5px 8px;text-align:center;">2</td><td style="border:1px solid #cbd5e1;padding:5px 10px;">Teori</td><td style="border:1px solid #cbd5e1;padding:5px 8px;"></td><td style="border:1px solid #cbd5e1;padding:5px 10px;"></td></tr>
          <tr><td style="border:1px solid #cbd5e1;padding:5px 8px;text-align:center;">3</td><td style="border:1px solid #cbd5e1;padding:5px 10px;">Praktik</td><td style="border:1px solid #cbd5e1;padding:5px 8px;"></td><td style="border:1px solid #cbd5e1;padding:5px 10px;"></td></tr>
          <tr><td style="border:1px solid #cbd5e1;padding:5px 8px;text-align:center;">4</td><td style="border:1px solid #cbd5e1;padding:5px 10px;">Kemampuan mengemukakan pendapat</td><td style="border:1px solid #cbd5e1;padding:5px 8px;"></td><td style="border:1px solid #cbd5e1;padding:5px 10px;"></td></tr>
          <tr style="background:#eff6ff;font-weight:700;color:#172554;">
            <td colspan="2" style="border:1px solid #cbd5e1;padding:6px 10px;text-align:right;">Rata-Rata Nilai Sidang (C)</td>
            <td style="border:1px solid #cbd5e1;padding:6px 8px;"></td>
            <td style="border:1px solid #cbd5e1;padding:6px 10px;font-size:10px;color:#475569;text-align:center;">Jumlah ÷ 4</td>
          </tr>
        </tbody>
      </table>

      <!-- REKAP NILAI AKHIR -->
      <table style="width:100%;border-collapse:collapse;font-size:11.5px;margin-bottom:18px;background:#fffbeb;border:1.5px solid #fcd34d;">
        <tr>
          <td style="padding:8px 12px;width:58%;border-right:1px solid #fcd34d;">
            <div style="font-weight:700;color:#172554;">Rumus Nilai Akhir PKL:</div>
            <div style="font-size:11px;color:#334155;margin-top:2px;">(${wInd}% × Rata-rata A) + (${wLap}% × Rata-rata B) + (${wSid}% × Rata-rata C)</div>
            <div style="font-size:10.5px;color:#64748b;margin-top:4px;">Predikat: <strong>Sangat Baik</strong> (≥${settings.minSangatBaik}) • <strong>Baik</strong> (${settings.minBaik}–${settings.minSangatBaik - 1}) • <strong>Cukup</strong> (${settings.minCukup}–${settings.minBaik - 1}) • <strong>Kurang</strong> (&lt;${settings.minCukup})</div>
          </td>
          <td style="padding:8px 12px;width:21%;text-align:center;border-right:1px solid #fcd34d;">
            <div style="font-size:10px;font-weight:700;color:#64748b;text-transform:uppercase;">Nilai Akhir</div>
            <div style="height:28px;"></div>
          </td>
          <td style="padding:8px 12px;width:21%;text-align:center;">
            <div style="font-size:10px;font-weight:700;color:#64748b;text-transform:uppercase;">Hasil / Predikat</div>
            <div style="height:28px;"></div>
          </td>
        </tr>
      </table>

      <!-- TANDA TANGAN PENILAI -->
      <table style="width:100%;border-collapse:collapse;font-size:11.5px;text-align:center;">
        <tr>
          <td style="width:33.3%;vertical-align:top;">
            <div>Pembimbing Industri / DU-DI,</div>
            <div style="height:56px;"></div>
            <div>( ........................................ )</div>
          </td>
          <td style="width:33.3%;vertical-align:top;">
            <div>Pembimbing Laporan PKL,</div>
            <div style="height:56px;"></div>
            <div>( ........................................ )</div>
          </td>
          <td style="width:33.3%;vertical-align:top;">
            <div>${escapeHtml(settings.cityDate)}<br>Penguji Sidang PKL,</div>
            <div style="height:42px;"></div>
            <div>( ........................................ )</div>
          </td>
        </tr>
      </table>
    </div>
  `;

  document.body.appendChild(stage);

  try {
    const sheetEl = document.getElementById('rubric-a4-sheet');
    const canvas = await html2canvas(sheetEl, {
      scale: 2,
      useCORS: true,
      backgroundColor: '#ffffff'
    });

    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4'
    });

    pdf.addImage(canvas.toDataURL('image/jpeg', 0.96), 'JPEG', 0, 0, 210, 297);
    const safeSchool = settings.schoolName.replace(/[^a-zA-Z0-9]+/g, '_');
    pdf.save(`Blangko_Format_Penilaian_PKL_${safeSchool}.pdf`);
    showToast('Blangko Format Penilaian PDF (A4) berhasil diunduh.', 'success');
  } catch (err) {
    console.error(err);
    showToast('Gagal membuat PDF format penilaian.', 'error');
  } finally {
    stage.remove();
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = origHTML;
    }
    lucide.createIcons();
  }
}

// ==================== CALCULATION ENGINE ====================
function calculateStudentMetrics(s) {
  const n = (v) => Math.min(100, Math.max(0, Number(v) || 0));
  s.disiplin = n(s.disiplin);
  s.motivasi = n(s.motivasi);
  s.kualitas = n(s.kualitas);
  s.inisiatif = n(s.inisiatif);
  s.perilaku = n(s.perilaku);

  s.sistematika = n(s.sistematika);
  s.bahasa = n(s.bahasa);
  s.lampiran = n(s.lampiran);
  s.kerapihan = n(s.kerapihan);

  s.sikap = n(s.sikap);
  s.teori = n(s.teori);
  s.praktik = n(s.praktik);
  s.pendapat = n(s.pendapat);

  const rataIndustri = (s.disiplin + s.motivasi + s.kualitas + s.inisiatif + s.perilaku) / 5;
  const rataLaporan = (s.sistematika + s.bahasa + s.lampiran + s.kerapihan) / 4;
  const rataSidang = (s.sikap + s.teori + s.praktik + s.pendapat) / 4;

  const w1 = (Number(settings.weightIndustri) || 40) / 100;
  const w2 = (Number(settings.weightLaporan) || 30) / 100;
  const w3 = (Number(settings.weightSidang) || 30) / 100;

  const nilaiAkhir = (rataIndustri * w1) + (rataLaporan * w2) + (rataSidang * w3);

  s.rataIndustri = Number(rataIndustri.toFixed(2));
  s.rataLaporan = Number(rataLaporan.toFixed(2));
  s.rataSidang = Number(rataSidang.toFixed(2));
  s.nilaiAkhir = Number(nilaiAkhir.toFixed(2));
  s.hasil = getPredikat(s.nilaiAkhir);
  return s;
}

function getPredikat(score) {
  if (score >= Number(settings.minSangatBaik)) return 'Sangat Baik';
  if (score >= Number(settings.minBaik)) return 'Baik';
  if (score >= Number(settings.minCukup)) return 'Cukup';
  return 'Kurang';
}

function recalculateAllStudents() {
  students = students.map((s, idx) => {
    s.no = idx + 1;
    return calculateStudentMetrics(s);
  });
}

// ==================== NAVIGATION & UI ====================
function switchTab(tabName) {
  if (isStudentPortalLocked) return;

  document.querySelectorAll('.tab-view').forEach(el => el.classList.add('hidden'));
  document.getElementById('tab-' + tabName).classList.remove('hidden');

  document.querySelectorAll('.nav-btn').forEach(btn => {
    if (btn.dataset.nav === tabName) {
      btn.className = 'nav-btn w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all bg-blue-600 text-white shadow-md shadow-blue-600/20';
    } else {
      btn.className = 'nav-btn w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-all';
    }
  });

  const titles = {
    dashboard: ['Dashboard Analitik', 'Ringkasan capaian nilai Praktik Kerja Lapangan (PKL)'],
    nilai: ['Data Nilai Siswa (25 Kolom)', 'Kelola nilai industri, laporan, sidang, format penilaian, serta import & export'],
    sertifikat: ['Sertifikat & Transkrip Nilai', 'Pratinjau A4 Landscape 2 halaman, tanda tangan digital, QR verifikasi & unduh PDF'],
    sheets: ['Database Google Sheets', 'Sinkronisasi data dua arah dengan Google Sheets Web App'],
    pengaturan: ['Pengaturan Sekolah & Penilaian', 'Konfigurasi identitas kop sertifikat, redaksi & waktu PKL, pejabat, bobot nilai, dan password admin']
  };
  document.getElementById('page-title').textContent = titles[tabName][0];
  document.getElementById('page-subtitle').textContent = titles[tabName][1];

  if (tabName === 'dashboard') renderDashboard();
  if (tabName === 'sertifikat') {
    const select = document.getElementById('cert-student-select');
    if (select.value) renderCertificate(select.value);
    syncSignatureManagerUI();
    setTimeout(adjustCertificatePreviewScale, 20);
  }
  if (tabName === 'pengaturan') {
    updateSettingsPreview();
  }
  toggleSidebar(false);
}

function toggleSidebar(open) {
  if (isStudentPortalLocked) return;
  const sidebar = document.getElementById('sidebar');
  const backdrop = document.getElementById('sidebar-backdrop');
  if (open) {
    sidebar.classList.remove('-translate-x-full');
    backdrop.classList.remove('hidden');
  } else {
    sidebar.classList.add('-translate-x-full');
    backdrop.classList.add('hidden');
  }
}

function refreshAllUI() {
  if (isStudentPortalLocked) return;
  document.getElementById('sidebar-school-name').textContent = settings.schoolName;
  updateJurusanFilterOptions();
  renderTable();
  renderDashboard();
  populateCertificateDropdown();
  updateGSStatusUI();
  lucide.createIcons();
}

// ==================== DASHBOARD & CHARTS ====================
function renderDashboard() {
  if (isStudentPortalLocked) return;
  const total = students.length;
  const avg = total ? (students.reduce((acc, s) => acc + s.nilaiAkhir, 0) / total) : 0;
  const passed = students.filter(s => s.nilaiAkhir >= Number(settings.minCukup)).length;
  const passRate = total ? Math.round((passed / total) * 100) : 0;
  const companies = new Set(students.map(s => s.perusahaan.trim().toLowerCase()).filter(Boolean)).size;

  document.getElementById('kpi-total').textContent = total;
  document.getElementById('kpi-avg').textContent = avg.toFixed(2);
  document.getElementById('kpi-pass').textContent = passRate + '%';
  document.getElementById('kpi-pass-sub').textContent = `${passed} dari ${total} siswa lulus`;
  document.getElementById('kpi-companies').textContent = companies;

  const top5 = [...students].sort((a, b) => b.nilaiAkhir - a.nilaiAkhir).slice(0, 5);
  const topBody = document.getElementById('top-students-body');
  if (!top5.length) {
    topBody.innerHTML = `<tr><td colspan="8" class="py-8 text-center text-slate-400">Belum ada data nilai siswa.</td></tr>`;
  } else {
    topBody.innerHTML = top5.map((s, i) => `
      <tr class="hover:bg-slate-50/80 transition">
        <td class="py-3 px-4 font-bold text-slate-700">#${i + 1}</td>
        <td class="py-3 px-4 font-mono text-xs text-slate-600">${escapeHtml(s.nis)}</td>
        <td class="py-3 px-4 font-semibold text-slate-800">${escapeHtml(s.nama)}</td>
        <td class="py-3 px-4 text-slate-600">${escapeHtml(s.jurusan)}</td>
        <td class="py-3 px-4 text-slate-600">${escapeHtml(s.perusahaan)}</td>
        <td class="py-3 px-4 text-center font-extrabold text-blue-700">${s.nilaiAkhir.toFixed(2)}</td>
        <td class="py-3 px-4 text-center">${getPredikatBadge(s.hasil)}</td>
        <td class="py-3 px-4 text-right">
          <button onclick="openCertificateFor('${s.id}')" class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-amber-50 text-amber-700 hover:bg-amber-100 transition">
            <i data-lucide="award" class="w-3.5 h-3.5"></i> Sertifikat
          </button>
        </td>
      </tr>
    `).join('');
  }

  renderCharts();
  lucide.createIcons();
}

function renderCharts() {
  const counts = { 'Sangat Baik': 0, 'Baik': 0, 'Cukup': 0, 'Kurang': 0 };
  students.forEach(s => { if (counts[s.hasil] !== undefined) counts[s.hasil]++; });

  const ctx1 = document.getElementById('chart-predikat');
  if (chartPredikatInstance) chartPredikatInstance.destroy();
  chartPredikatInstance = new Chart(ctx1, {
    type: 'doughnut',
    data: {
      labels: Object.keys(counts),
      datasets: [{
        data: Object.values(counts),
        backgroundColor: ['#10b981', '#3b82f6', '#f59e0b', '#ef4444'],
        borderWidth: 2,
        borderColor: '#ffffff'
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: 'bottom' } }
    }
  });

  const jurMap = {};
  students.forEach(s => {
    const j = s.jurusan || 'Umum';
    if (!jurMap[j]) jurMap[j] = { sum: 0, count: 0 };
    jurMap[j].sum += s.nilaiAkhir;
    jurMap[j].count++;
  });
  const jurLabels = Object.keys(jurMap);
  const jurAvgs = jurLabels.map(j => Number((jurMap[j].sum / jurMap[j].count).toFixed(2)));

  const ctx2 = document.getElementById('chart-jurusan');
  if (chartJurusanInstance) chartJurusanInstance.destroy();
  chartJurusanInstance = new Chart(ctx2, {
    type: 'bar',
    data: {
      labels: jurLabels,
      datasets: [{
        label: 'Rata-rata Nilai Akhir',
        data: jurAvgs,
        backgroundColor: '#2563eb',
        borderRadius: 8
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: { y: { beginAtZero: true, max: 100 } },
      plugins: { legend: { display: false } }
    }
  });
}

// ==================== 25-COLUMN TABLE ====================
function updateJurusanFilterOptions() {
  const select = document.getElementById('filter-jurusan');
  if (!select) return;
  const current = select.value;
  const jurs = [...new Set(students.map(s => s.jurusan).filter(Boolean))].sort();
  select.innerHTML = `<option value="">Semua Jurusan</option>` + jurs.map(j => `<option value="${escapeHtml(j)}">${escapeHtml(j)}</option>`).join('');
  select.value = current;
}

function renderTable() {
  if (isStudentPortalLocked) return;
  const q = document.getElementById('search-input').value.toLowerCase().trim();
  const fJur = document.getElementById('filter-jurusan').value;
  const fHasil = document.getElementById('filter-hasil').value;

  const filtered = students.filter(s => {
    const matchQ = !q || s.nis.toLowerCase().includes(q) || s.nama.toLowerCase().includes(q) || s.perusahaan.toLowerCase().includes(q);
    const matchJur = !fJur || s.jurusan === fJur;
    const matchHasil = !fHasil || s.hasil === fHasil;
    return matchQ && matchJur && matchHasil;
  });

  const tbody = document.getElementById('nilai-table-body');
  document.getElementById('table-count-info').textContent = `Menampilkan ${filtered.length} dari ${students.length} data siswa`;

  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="26" class="py-10 text-center text-slate-400">Tidak ada data yang sesuai filter.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered.map((s, idx) => `
    <tr class="hover:bg-blue-50/40 transition group">
      <td class="py-2.5 px-3 text-center font-semibold text-slate-600 sticky-col-1 bg-white group-hover:bg-blue-50/40 border-r border-slate-200">${idx + 1}</td>
      <td class="py-2.5 px-3 font-mono text-slate-700 sticky-col-2 bg-white group-hover:bg-blue-50/40 border-r border-slate-200">${escapeHtml(s.nis)}</td>
      <td class="py-2.5 px-3 font-bold text-slate-900 sticky-col-3 bg-white group-hover:bg-blue-50/40 border-r border-slate-200">${escapeHtml(s.nama)}</td>
      <td class="py-2.5 px-3 text-slate-700">${escapeHtml(s.jurusan)}</td>
      <td class="py-2.5 px-3 text-slate-700">${escapeHtml(s.perusahaan)}</td>
      <td class="py-2.5 px-3 text-center text-slate-600">${formatDateID(s.tglLahir)}</td>
      <td class="py-2.5 px-3 text-slate-700 border-r border-slate-200">${escapeHtml(s.tempatLahir)}</td>

      <td class="py-2.5 px-2.5 text-center">${s.disiplin}</td>
      <td class="py-2.5 px-2.5 text-center">${s.motivasi}</td>
      <td class="py-2.5 px-2.5 text-center">${s.kualitas}</td>
      <td class="py-2.5 px-2.5 text-center">${s.inisiatif}</td>
      <td class="py-2.5 px-2.5 text-center">${s.perilaku}</td>
      <td class="py-2.5 px-3 text-center font-bold bg-blue-50/60 text-blue-900 border-r border-slate-200">${s.rataIndustri.toFixed(2)}</td>

      <td class="py-2.5 px-2.5 text-center">${s.sistematika}</td>
      <td class="py-2.5 px-2.5 text-center">${s.bahasa}</td>
      <td class="py-2.5 px-2.5 text-center">${s.lampiran}</td>
      <td class="py-2.5 px-2.5 text-center">${s.kerapihan}</td>
      <td class="py-2.5 px-3 text-center font-bold bg-indigo-50/60 text-indigo-900 border-r border-slate-200">${s.rataLaporan.toFixed(2)}</td>

      <td class="py-2.5 px-2.5 text-center">${s.sikap}</td>
      <td class="py-2.5 px-2.5 text-center">${s.teori}</td>
      <td class="py-2.5 px-2.5 text-center">${s.praktik}</td>
      <td class="py-2.5 px-2.5 text-center">${s.pendapat}</td>
      <td class="py-2.5 px-3 text-center font-bold bg-teal-50/60 text-teal-900 border-r border-slate-200">${s.rataSidang.toFixed(2)}</td>

      <td class="py-2.5 px-3 text-center font-extrabold bg-amber-50/70 text-amber-950">${s.nilaiAkhir.toFixed(2)}</td>
      <td class="py-2.5 px-3 text-center bg-amber-50/70 border-r border-slate-200">${getPredikatBadge(s.hasil)}</td>

      <td class="py-2.5 px-3 text-center whitespace-nowrap">
        <div class="inline-flex items-center gap-1">
          <button onclick="openCertificateFor('${s.id}')" title="Cetak Sertifikat" class="p-1.5 rounded-lg bg-amber-50 text-amber-700 hover:bg-amber-100 transition">
            <i data-lucide="award" class="w-4 h-4"></i>
          </button>
          <button onclick="openStudentModal('${s.id}')" title="Edit Data" class="p-1.5 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 transition">
            <i data-lucide="pencil" class="w-4 h-4"></i>
          </button>
          <button onclick="deleteStudent('${s.id}')" title="Hapus Data" class="p-1.5 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 transition">
            <i data-lucide="trash-2" class="w-4 h-4"></i>
          </button>
        </div>
      </td>
    </tr>
  `).join('');

  lucide.createIcons();
}

function getPredikatBadge(hasil) {
  const map = {
    'Sangat Baik': 'bg-emerald-100 text-emerald-800',
    'Baik': 'bg-blue-100 text-blue-800',
    'Cukup': 'bg-amber-100 text-amber-800',
    'Kurang': 'bg-rose-100 text-rose-800'
  };
  const cls = map[hasil] || 'bg-slate-100 text-slate-700';
  return `<span class="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold ${cls}">${escapeHtml(hasil)}</span>`;
}

// ==================== CRUD MODAL ====================
function openStudentModal(id = null) {
  if (isStudentPortalLocked) return;
  const modal = document.getElementById('student-modal');
  const form = document.getElementById('student-form');
  form.reset();

  if (id) {
    const s = students.find(item => item.id === id);
    if (!s) return;
    document.getElementById('modal-title').textContent = 'Edit Data Nilai Siswa PKL';
    document.getElementById('f-id').value = s.id;
    document.getElementById('f-nis').value = s.nis;
    document.getElementById('f-nama').value = s.nama;
    document.getElementById('f-jurusan').value = s.jurusan;
    document.getElementById('f-perusahaan').value = s.perusahaan;
    document.getElementById('f-tglLahir').value = s.tglLahir;
    document.getElementById('f-tempatLahir').value = s.tempatLahir;

    document.getElementById('f-disiplin').value = s.disiplin;
    document.getElementById('f-motivasi').value = s.motivasi;
    document.getElementById('f-kualitas').value = s.kualitas;
    document.getElementById('f-inisiatif').value = s.inisiatif;
    document.getElementById('f-perilaku').value = s.perilaku;

    document.getElementById('f-sistematika').value = s.sistematika;
    document.getElementById('f-bahasa').value = s.bahasa;
    document.getElementById('f-lampiran').value = s.lampiran;
    document.getElementById('f-kerapihan').value = s.kerapihan;

    document.getElementById('f-sikap').value = s.sikap;
    document.getElementById('f-teori').value = s.teori;
    document.getElementById('f-praktik').value = s.praktik;
    document.getElementById('f-pendapat').value = s.pendapat;
  } else {
    document.getElementById('modal-title').textContent = 'Tambah Data Nilai Siswa PKL';
    document.getElementById('f-id').value = '';
  }

  recalcModalScores();
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closeStudentModal() {
  if (isStudentPortalLocked) return;
  const modal = document.getElementById('student-modal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function recalcModalScores() {
  if (isStudentPortalLocked) return;
  const dummy = calculateStudentMetrics({
    disiplin: document.getElementById('f-disiplin').value,
    motivasi: document.getElementById('f-motivasi').value,
    kualitas: document.getElementById('f-kualitas').value,
    inisiatif: document.getElementById('f-inisiatif').value,
    perilaku: document.getElementById('f-perilaku').value,
    sistematika: document.getElementById('f-sistematika').value,
    bahasa: document.getElementById('f-bahasa').value,
    lampiran: document.getElementById('f-lampiran').value,
    kerapihan: document.getElementById('f-kerapihan').value,
    sikap: document.getElementById('f-sikap').value,
    teori: document.getElementById('f-teori').value,
    praktik: document.getElementById('f-praktik').value,
    pendapat: document.getElementById('f-pendapat').value
  });

  document.getElementById('live-rata-industri').textContent = dummy.rataIndustri.toFixed(2);
  document.getElementById('live-rata-laporan').textContent = dummy.rataLaporan.toFixed(2);
  document.getElementById('live-rata-sidang').textContent = dummy.rataSidang.toFixed(2);
  document.getElementById('live-nilai-akhir').textContent = dummy.nilaiAkhir.toFixed(2);
  document.getElementById('live-hasil').textContent = dummy.hasil;
}

function saveStudentForm(e) {
  e.preventDefault();
  if (isStudentPortalLocked) return;

  const existingId = document.getElementById('f-id').value;
  const obj = calculateStudentMetrics({
    id: existingId || 'std_' + Date.now(),
    nis: document.getElementById('f-nis').value.trim(),
    nama: document.getElementById('f-nama').value.trim(),
    jurusan: document.getElementById('f-jurusan').value.trim(),
    perusahaan: document.getElementById('f-perusahaan').value.trim(),
    tglLahir: document.getElementById('f-tglLahir').value,
    tempatLahir: document.getElementById('f-tempatLahir').value.trim(),
    disiplin: document.getElementById('f-disiplin').value,
    motivasi: document.getElementById('f-motivasi').value,
    kualitas: document.getElementById('f-kualitas').value,
    inisiatif: document.getElementById('f-inisiatif').value,
    perilaku: document.getElementById('f-perilaku').value,
    sistematika: document.getElementById('f-sistematika').value,
    bahasa: document.getElementById('f-bahasa').value,
    lampiran: document.getElementById('f-lampiran').value,
    kerapihan: document.getElementById('f-kerapihan').value,
    sikap: document.getElementById('f-sikap').value,
    teori: document.getElementById('f-teori').value,
    praktik: document.getElementById('f-praktik').value,
    pendapat: document.getElementById('f-pendapat').value
  });

  if (existingId) {
    const idx = students.findIndex(s => s.id === existingId);
    if (idx !== -1) students[idx] = obj;
    showToast('Data siswa berhasil diperbarui.', 'success');
  } else {
    students.push(obj);
    showToast('Data nilai siswa baru ditambahkan.', 'success');
  }

  recalculateAllStudents();
  persistStudents(true);
  closeStudentModal();
}

function deleteStudent(id) {
  if (isStudentPortalLocked) return;
  if (!confirm('Hapus data nilai siswa ini?')) return;
  students = students.filter(s => s.id !== id);
  recalculateAllStudents();
  persistStudents(true);
  showToast('Data siswa dihapus.', 'info');
}

function clearAllData() {
  if (isStudentPortalLocked) return;
  if (!confirm('Yakin ingin mengosongkan seluruh tabel nilai siswa?')) return;
  students = [];
  persistStudents(true);
  showToast('Seluruh data berhasil dikosongkan.', 'info');
}

// ==================== IMPORT & EXPORT (EXCEL / CSV) ====================
const EXCEL_HEADERS_25 = [
  'No', 'NIS', 'Nama', 'Jurusan', 'Nama perusahaan', 'Tgl lahir', 'Tempat lahir',
  'Disiplin kerja', 'Kemajuan dan motifasi kerja', 'Kualitas kerja', 'Inisatif kerja dan keaktifan kerja', 'Prilaku', 'Rata-rata Industri',
  'Sistematika penulisan laporan', 'Penggunaan bahasa indonesia', 'Kelengkapan lampuran', 'Ditik dan jilid rapih', 'Rata-rata Laporan',
  'Sikap', 'Teori', 'Praktik', 'Kemampuan mengemukankan pendapat', 'Rata-rata Sidang',
  'Nilai akhir', 'Hasil'
];

function downloadExcelTemplate() {
  if (isStudentPortalLocked) return;
  const sampleRow = [
    1, '24251099', 'Contoh Nama Siswa', 'Rekayasa Perangkat Lunak', 'Kantor Desa Wanakerta', '2008-05-10', 'Garut',
    90, 88, 92, 89, 91, 90.00,
    87, 89, 88, 90, 88.50,
    92, 88, 90, 89, 89.75,
    89.48, 'Baik'
  ];
  const ws = XLSX.utils.aoa_to_sheet([EXCEL_HEADERS_25, sampleRow]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'TemplateNilaiPKL');
  XLSX.writeFile(wb, 'Template_Input_Nilai_PKL_25_Kolom.xlsx');
  showToast('Template Excel 25 kolom berhasil diunduh.', 'success');
}

function exportData(format) {
  if (isStudentPortalLocked) return;
  if (!students.length) {
    showToast('Tidak ada data untuk diekspor.', 'error');
    return;
  }
  const rows = students.map((s, idx) => [
    idx + 1, s.nis, s.nama, s.jurusan, s.perusahaan, s.tglLahir, s.tempatLahir,
    s.disiplin, s.motivasi, s.kualitas, s.inisiatif, s.perilaku, s.rataIndustri,
    s.sistematika, s.bahasa, s.lampiran, s.kerapihan, s.rataLaporan,
    s.sikap, s.teori, s.praktik, s.pendapat, s.rataSidang,
    s.nilaiAkhir, s.hasil
  ]);
  const ws = XLSX.utils.aoa_to_sheet([EXCEL_HEADERS_25, ...rows]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'DataNilaiPKL');
  const filename = `Rekap_Nilai_PKL.${format}`;
  XLSX.writeFile(wb, filename, { bookType: format });
  showToast(`Data berhasil diekspor ke ${filename}.`, 'success');
}

function handleImportFile(e) {
  if (isStudentPortalLocked) return;
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function (evt) {
    try {
      const data = new Uint8Array(evt.target.result);
      const workbook = XLSX.read(data, { type: 'array' });
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      const jsonRows = XLSX.utils.sheet_to_json(firstSheet, { header: 1 });

      if (jsonRows.length < 2) {
        showToast('File kosong atau format tidak sesuai.', 'error');
        return;
      }

      let importedCount = 0;
      for (let i = 1; i < jsonRows.length; i++) {
        const r = jsonRows[i];
        if (!r || (!r[1] && !r[2])) continue;
        const s = calculateStudentMetrics({
          id: 'std_' + Date.now() + '_' + i,
          nis: String(r[1] || '').trim(),
          nama: String(r[2] || '').trim(),
          jurusan: String(r[3] || '').trim(),
          perusahaan: String(r[4] || '').trim(),
          tglLahir: normalizeExcelDate(r[5]),
          tempatLahir: String(r[6] || '').trim(),
          disiplin: r[7],
          motivasi: r[8],
          kualitas: r[9],
          inisiatif: r[10],
          perilaku: r[11],
          sistematika: r[13],
          bahasa: r[14],
          lampiran: r[15],
          kerapihan: r[16],
          sikap: r[18],
          teori: r[19],
          praktik: r[20],
          pendapat: r[21]
        });
        students.push(s);
        importedCount++;
      }

      recalculateAllStudents();
      persistStudents(true);
      showToast(`Berhasil mengimpor ${importedCount} data siswa.`, 'success');
    } catch (err) {
      showToast('Gagal membaca file Excel/CSV.', 'error');
    } finally {
      e.target.value = '';
    }
  };
  reader.readAsArrayBuffer(file);
}

function normalizeExcelDate(val) {
  if (!val) return '';
  if (typeof val === 'number') {
    const utcDays = Math.floor(val - 25569);
    const date = new Date(utcDays * 86400 * 1000);
    return date.toISOString().split('T')[0];
  }
  return String(val).trim();
}

// ==================== CERTIFICATE RENDERING & EXACT A4 PDF ====================
function adjustCertificatePreviewScale() {
  const box = document.getElementById('cert-viewport-box');
  const host = document.getElementById('cert-scale-host');
  const area = document.getElementById('print-area');
  if (!box || !area || box.offsetParent === null) return;

  const availableWidth = box.clientWidth - 32;
  const targetWidth = 1123;
  const scale = availableWidth < targetWidth ? (availableWidth / targetWidth) : 1;

  area.style.transform = `scale(${scale})`;
  host.style.height = `${Math.ceil(1612 * scale)}px`;
}

function populateCertificateDropdown() {
  if (isStudentPortalLocked) return;
  const select = document.getElementById('cert-student-select');
  const prev = select.value;
  if (!students.length) {
    select.innerHTML = `<option value="">-- Belum ada data siswa --</option>`;
    return;
  }
  select.innerHTML = students.map((s, idx) =>
    `<option value="${s.id}">${idx + 1}. ${escapeHtml(s.nama)} (${escapeHtml(s.nis)}) — ${escapeHtml(s.jurusan)}</option>`
  ).join('');

  if (prev && students.some(s => s.id === prev)) {
    select.value = prev;
  } else {
    select.value = students[0].id;
  }
  if (!portalStudent) {
    renderCertificate(select.value);
  }
}

function openCertificateFor(studentId) {
  if (isStudentPortalLocked) return;
  switchTab('sertifikat');
  const select = document.getElementById('cert-student-select');
  select.value = studentId;
  renderCertificate(studentId);
  setTimeout(adjustCertificatePreviewScale, 20);
}

function buildCertificateNarrative(templateText, schoolName, jurusan, perusahaan, tglMulai, tglSelesai) {
  const rawTemplate = (templateText || DEFAULT_NARASI_TEMPLATE).trim();
  const safeHtml = escapeHtml(rawTemplate);

  const replacers = {
    '{sekolah}': `<strong style="color:#172554;">${escapeHtml(schoolName)}</strong>`,
    '{jurusan}': `<strong style="color:#172554;">${escapeHtml(jurusan)}</strong>`,
    '{perusahaan}': `<strong style="color:#172554;">${escapeHtml(perusahaan)}</strong>`,
    '{tgl_mulai}': `<strong style="color:#172554;">${escapeHtml(formatDateID(tglMulai))}</strong>`,
    '{tgl_selesai}': `<strong style="color:#172554;">${escapeHtml(formatDateID(tglSelesai))}</strong>`
  };

  let result = safeHtml;
  Object.keys(replacers).forEach(tag => {
    result = result.split(tag).join(replacers[tag]);
  });
  return result;
}

function renderCertificate(studentId) {
  if (isStudentPortalLocked) return;
  const idx = students.findIndex(s => s.id === studentId);
  const s = idx !== -1 ? students[idx] : students[0];
  if (!s) return;
  renderCertificateObject(s, idx >= 0 ? idx : 0);
}

function renderCertificateObject(s, idx = 0, certNoOverride = '') {
  const nomorUrut = String(idx + 1).padStart(3, '0');
  const fullCertNo = certNoOverride || `${settings.certPrefix}${nomorUrut}/PKL/${new Date().getFullYear()}`;

  const logoCell = document.getElementById('cert-logo-cell');
  const logoImg = document.getElementById('cert-logo-img');
  const wmImg = document.getElementById('cert-watermark-img');
  if (settings.logoBase64) {
    logoImg.src = settings.logoBase64;
    logoCell.classList.remove('hidden');
    wmImg.src = settings.logoBase64;
    wmImg.classList.remove('hidden');
  } else {
    logoCell.classList.add('hidden');
    wmImg.classList.add('hidden');
  }

  // Page 1 Data
  document.getElementById('cert-instansi').textContent = settings.instansi;
  document.getElementById('cert-school-name').textContent = settings.schoolName;
  document.getElementById('cert-school-address').textContent = settings.schoolAddress;
  document.getElementById('cert-number').textContent = fullCertNo;

  document.getElementById('cert-student-name').textContent = s.nama.toUpperCase();
  document.getElementById('cert-student-nis').textContent = s.nis;
  document.getElementById('cert-student-ttl').textContent = `${s.tempatLahir}, ${formatDateID(s.tglLahir)}`;
  document.getElementById('cert-student-jurusan').textContent = s.jurusan;

  document.getElementById('cert-narasi').innerHTML = buildCertificateNarrative(
    settings.certNarasiTemplate,
    settings.schoolName,
    s.jurusan,
    s.perusahaan,
    settings.tglMulaiPKL,
    settings.tglSelesaiPKL
  );

  document.getElementById('cert-final-score').textContent = Number(s.nilaiAkhir).toFixed(2);
  document.getElementById('cert-final-grade').textContent = String(s.hasil || '').toUpperCase();

  document.getElementById('cert-city-date').textContent = settings.cityDate;
  document.getElementById('cert-kepsek-name').textContent = settings.kepsekName;
  document.getElementById('cert-kepsek-nip').textContent = settings.kepsekNip;
  document.getElementById('cert-signer2-role').textContent = settings.signer2Role;
  document.getElementById('cert-signer2-name').textContent = settings.signer2Name;
  document.getElementById('cert-signer2-nip').textContent = settings.signer2Nip;

  // Render QR Code dengan fallback aman
  const shareUrl = getStudentCertShareURL(s, idx);
  currentShareUrl = shareUrl;
  const fallbackShortUrl = `${getBaseAppUrl()}?nis=${encodeURIComponent(s.nis)}`;
  const qrBox = document.getElementById('cert-qrcode');
  renderCrispQRCode(qrBox, shareUrl, fallbackShortUrl);

  // Page 2 Data (Transkrip)
  document.getElementById('trans-school-name').textContent = settings.schoolName;
  document.getElementById('trans-cert-number').textContent = fullCertNo;
  document.getElementById('trans-company').textContent = s.perusahaan;
  document.getElementById('trans-name').textContent = s.nama;
  document.getElementById('trans-nis').textContent = s.nis;
  document.getElementById('trans-ttl').textContent = `${s.tempatLahir}, ${formatDateID(s.tglLahir)}`;
  document.getElementById('trans-jurusan').textContent = s.jurusan;

  document.getElementById('t-disiplin').textContent = s.disiplin;
  document.getElementById('t-motivasi').textContent = s.motivasi;
  document.getElementById('t-kualitas').textContent = s.kualitas;
  document.getElementById('t-inisiatif').textContent = s.inisiatif;
  document.getElementById('t-perilaku').textContent = s.perilaku;
  document.getElementById('t-rata-industri').textContent = Number(s.rataIndustri).toFixed(2);

  document.getElementById('t-sistematika').textContent = s.sistematika;
  document.getElementById('t-bahasa').textContent = s.bahasa;
  document.getElementById('t-lampiran').textContent = s.lampiran;
  document.getElementById('t-kerapihan').textContent = s.kerapihan;
  document.getElementById('t-rata-laporan').textContent = Number(s.rataLaporan).toFixed(2);

  document.getElementById('t-sikap').textContent = s.sikap;
  document.getElementById('t-teori').textContent = s.teori;
  document.getElementById('t-praktik').textContent = s.praktik;
  document.getElementById('t-pendapat').textContent = s.pendapat;
  document.getElementById('t-rata-sidang').textContent = Number(s.rataSidang).toFixed(2);

  document.getElementById('t-nilai-akhir').textContent = Number(s.nilaiAkhir).toFixed(2);
  document.getElementById('t-hasil').textContent = String(s.hasil || '').toUpperCase();

  document.getElementById('trans-kepsek-name').textContent = settings.kepsekName;
  document.getElementById('trans-kepsek-nip').textContent = settings.kepsekNip;
  document.getElementById('trans-city-date').textContent = settings.cityDate;
  document.getElementById('trans-signer2-role').textContent = settings.signer2Role;
  document.getElementById('trans-signer2-name').textContent = settings.signer2Name;
  document.getElementById('trans-signer2-nip').textContent = settings.signer2Nip;

  // Terapkan Tanda Tangan Digital
  applySignaturesToCertificate();
}

async function downloadCertificatePDF() {
  const select = document.getElementById('cert-student-select');
  const s = portalStudent || (select ? students.find(item => item.id === select.value) : null);
  if (!s) {
    showToast('Pilih siswa terlebih dahulu.', 'error');
    return;
  }

  const btn = document.getElementById('btn-download-pdf') || document.getElementById('portal-btn-download-pdf');
  const origHTML = btn ? btn.innerHTML : '';
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = `<span>Membuat PDF...</span>`;
  }

  const host = document.getElementById('cert-scale-host');
  const printArea = document.getElementById('print-area');
  const savedScrollX = window.scrollX;
  const savedScrollY = window.scrollY;

  const captureStage = document.createElement('div');
  captureStage.style.position = 'absolute';
  captureStage.style.top = '0px';
  captureStage.style.left = '0px';
  captureStage.style.width = '1123px';
  captureStage.style.zIndex = '9999';
  captureStage.style.background = '#ffffff';
  captureStage.style.overflow = 'visible';

  const overlayCurtain = document.createElement('div');
  overlayCurtain.style.position = 'fixed';
  overlayCurtain.style.inset = '0';
  overlayCurtain.style.zIndex = '10000';
  overlayCurtain.style.background = 'rgba(15, 23, 42, 0.72)';
  overlayCurtain.style.display = 'flex';
  overlayCurtain.style.alignItems = 'center';
  overlayCurtain.style.justifyContent = 'center';
  overlayCurtain.innerHTML = `
    <div style="background:#ffffff;color:#0f172a;padding:18px 28px;border-radius:14px;font-weight:700;font-size:14px;box-shadow:0 20px 25px -5px rgba(0,0,0,0.2);">
      Menyiapkan dokumen PDF A4 presisi...
    </div>
  `;

  try {
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }

    document.body.appendChild(captureStage);
    document.body.appendChild(overlayCurtain);

    printArea.style.transform = 'none';
    printArea.style.gap = '0px';
    captureStage.appendChild(printArea);
    window.scrollTo(0, 0);

    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));

    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({
      orientation: 'landscape',
      unit: 'mm',
      format: 'a4',
      compress: true
    });

    const pages = ['cert-page-1', 'cert-page-2'];
    for (let i = 0; i < pages.length; i++) {
      const pageEl = document.getElementById(pages[i]);
      const prevShadow = pageEl.style.boxShadow;
      pageEl.style.boxShadow = 'none';

      const canvas = await html2canvas(pageEl, {
        scale: 2,
        useCORS: true,
        logging: false,
        width: 1123,
        height: 794,
        windowWidth: 1123,
        windowHeight: 794,
        x: 0,
        y: 0,
        scrollX: 0,
        scrollY: 0,
        backgroundColor: '#ffffff'
      });

      pageEl.style.boxShadow = prevShadow;

      if (i > 0) pdf.addPage('a4', 'landscape');
      pdf.addImage(canvas.toDataURL('image/jpeg', 0.98), 'JPEG', 0, 0, 297, 210, undefined, 'FAST');
    }

    pdf.save(`Sertifikat_PKL_${s.nis}_${s.nama.replace(/\s+/g, '_')}.pdf`);
    showToast('Sertifikat PDF ukuran A4 berhasil diunduh.', 'success');
  } catch (err) {
    console.error(err);
    showToast('Terjadi kesalahan saat membuat PDF.', 'error');
  } finally {
    printArea.style.gap = '24px';
    host.appendChild(printArea);
    captureStage.remove();
    overlayCurtain.remove();
    adjustCertificatePreviewScale();
    window.scrollTo(savedScrollX, savedScrollY);
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = origHTML;
    }
    lucide.createIcons();
  }
}

// ==================== GOOGLE SHEETS INTEGRATION ====================
function populateGSForm() {
  if (isStudentPortalLocked) return;
  document.getElementById('gs-url-input').value = gsConfig.url || '';
  document.getElementById('gs-autosync-checkbox').checked = Boolean(gsConfig.autoSync);
  updateGSStatusUI();
}

function updateGSStatusUI() {
  if (isStudentPortalLocked) return;
  const badge = document.getElementById('sidebar-sync-badge');
  const pill = document.getElementById('gs-status-pill');
  if (gsConfig.url) {
    badge.className = 'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/20 text-emerald-300';
    badge.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-emerald-400"></span> Google Sheets`;
    pill.className = 'px-3 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800';
    pill.textContent = gsConfig.autoSync ? 'Terhubung (Auto-Sync Aktif)' : 'Terhubung (Manual)';
  } else {
    badge.className = 'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/20 text-amber-300';
    badge.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-amber-400"></span> Lokal`;
    pill.className = 'px-3 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-600';
    pill.textContent = 'Belum Terhubung';
  }
}

function saveGoogleSheetsConfig() {
  if (isStudentPortalLocked) return;
  gsConfig.url = document.getElementById('gs-url-input').value.trim();
  gsConfig.autoSync = document.getElementById('gs-autosync-checkbox').checked;
  localStorage.setItem(STORAGE_GS_KEY, JSON.stringify(gsConfig));
  updateGSStatusUI();
  showToast('Konfigurasi Google Sheets disimpan.', 'success');
}

async function pushToGoogleSheets(notify = true) {
  if (isStudentPortalLocked) return;
  if (!gsConfig.url) {
    if (notify) showToast('Masukkan URL Web App Google Sheets terlebih dahulu.', 'error');
    return;
  }
  try {
    if (notify) showToast('Mengirim data ke Google Sheets...', 'info');
    const res = await fetch(gsConfig.url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'syncAll',
        students: students,
        settings: settings
      })
    });
    const data = await res.json();
    if (data.status === 'success') {
      if (notify) showToast(data.message || 'Sinkronisasi ke Google Sheets berhasil!', 'success');
    } else {
      if (notify) showToast('Gagal: ' + (data.message || 'Kesalahan server'), 'error');
    }
  } catch (err) {
    if (notify) showToast('Gagal terhubung ke Google Sheets. Periksa URL & izin akses Web App.', 'error');
  }
}

async function pullFromGoogleSheets(notify = true) {
  if (isStudentPortalLocked) return;
  if (!gsConfig.url) {
    if (notify) showToast('URL Google Sheets belum diatur di menu Database.', 'error');
    return;
  }
  try {
    if (notify) showToast('Menarik data dari Google Sheets...', 'info');
    const res = await fetch(gsConfig.url);
    const data = await res.json();
    if (data.status === 'success') {
      if (Array.isArray(data.students)) {
        students = data.students;
        recalculateAllStudents();
        localStorage.setItem(STORAGE_STUDENTS_KEY, JSON.stringify(students));
      }
      if (data.settings) {
        settings = { ...settings, ...data.settings };
        localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
        populateSettingsForm();
      }
      refreshAllUI();
      if (notify) showToast(`Berhasil memuat ${students.length} data siswa dari Google Sheets.`, 'success');
    } else {
      if (notify) showToast('Gagal mengambil data: ' + data.message, 'error');
    }
  } catch (err) {
    if (notify) showToast('Gagal menarik data dari Google Sheets.', 'error');
  }
}

// ==================== SCHOOL SETTINGS ====================
function populateSettingsForm() {
  if (isStudentPortalLocked) return;
  document.getElementById('set-instansi').value = settings.instansi;
  document.getElementById('set-school-name').value = settings.schoolName;
  document.getElementById('set-school-address').value = settings.schoolAddress;
  document.getElementById('set-cert-prefix').value = settings.certPrefix;
  document.getElementById('set-app-url').value = settings.appUrl || '';
  document.getElementById('set-tgl-mulai').value = settings.tglMulaiPKL;
  document.getElementById('set-tgl-selesai').value = settings.tglSelesaiPKL;
  document.getElementById('set-cert-narasi').value = settings.certNarasiTemplate || DEFAULT_NARASI_TEMPLATE;
  document.getElementById('set-city-date').value = settings.cityDate;
  document.getElementById('set-kepsek-name').value = settings.kepsekName;
  document.getElementById('set-kepsek-nip').value = settings.kepsekNip;
  document.getElementById('set-signer2-role').value = settings.signer2Role;
  document.getElementById('set-signer2-name').value = settings.signer2Name;
  document.getElementById('set-signer2-nip').value = settings.signer2Nip;

  document.getElementById('set-w-industri').value = settings.weightIndustri;
  document.getElementById('set-w-laporan').value = settings.weightLaporan;
  document.getElementById('set-w-sidang').value = settings.weightSidang;
  document.getElementById('set-min-sb').value = settings.minSangatBaik;
  document.getElementById('set-min-b').value = settings.minBaik;
  document.getElementById('set-min-c').value = settings.minCukup;
  document.getElementById('set-admin-password').value = settings.adminPassword || 'admin123';

  const prev = document.getElementById('set-logo-preview');
  if (settings.logoBase64) {
    prev.src = settings.logoBase64;
    prev.classList.remove('hidden');
  }
  updateSettingsPreview();
}

function insertNarasiTag(tag) {
  if (isStudentPortalLocked) return;
  const textarea = document.getElementById('set-cert-narasi');
  const start = textarea.selectionStart;
  const end = textarea.selectionEnd;
  const val = textarea.value;
  textarea.value = val.substring(0, start) + tag + val.substring(end);
  textarea.focus();
  textarea.selectionStart = textarea.selectionEnd = start + tag.length;
  updateSettingsPreview();
}

function resetDefaultNarasi() {
  if (isStudentPortalLocked) return;
  document.getElementById('set-cert-narasi').value = DEFAULT_NARASI_TEMPLATE;
  updateSettingsPreview();
}

function updateSettingsPreview() {
  if (isStudentPortalLocked) return;
  const school = document.getElementById('set-school-name').value.trim() || settings.schoolName;
  const tglMulai = document.getElementById('set-tgl-mulai').value || settings.tglMulaiPKL;
  const tglSelesai = document.getElementById('set-tgl-selesai').value || settings.tglSelesaiPKL;
  const narasiTpl = document.getElementById('set-cert-narasi').value || DEFAULT_NARASI_TEMPLATE;
  const sampleJurusan = students[0]?.jurusan || 'Rekayasa Perangkat Lunak';
  const sampleCompany = students[0]?.perusahaan || 'Kantor Desa Wanakerta';

  const prevBox = document.getElementById('settings-narasi-preview');
  if (prevBox) {
    prevBox.innerHTML = `"${buildCertificateNarrative(narasiTpl, school, sampleJurusan, sampleCompany, tglMulai, tglSelesai)}"`;
  }
}

function handleLogoUpload(e) {
  if (isStudentPortalLocked) return;
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function (evt) {
    settings.logoBase64 = evt.target.result;
    const prev = document.getElementById('set-logo-preview');
    prev.src = settings.logoBase64;
    prev.classList.remove('hidden');
  };
  reader.readAsDataURL(file);
}

function saveAppSettings(e) {
  e.preventDefault();
  if (isStudentPortalLocked) return;

  const w1 = Number(document.getElementById('set-w-industri').value);
  const w2 = Number(document.getElementById('set-w-laporan').value);
  const w3 = Number(document.getElementById('set-w-sidang').value);

  if (w1 + w2 + w3 !== 100) {
    showToast(`Total bobot aspek harus 100% (saat ini ${w1 + w2 + w3}%).`, 'error');
    return;
  }

  const newPass = document.getElementById('set-admin-password').value.trim();
  if (newPass.length < 4) {
    showToast('Password admin minimal 4 karakter.', 'error');
    return;
  }

  settings.instansi = document.getElementById('set-instansi').value.trim();
  settings.schoolName = document.getElementById('set-school-name').value.trim();
  settings.schoolAddress = document.getElementById('set-school-address').value.trim();
  settings.certPrefix = document.getElementById('set-cert-prefix').value.trim();
  settings.appUrl = document.getElementById('set-app-url').value.trim();
  settings.tglMulaiPKL = document.getElementById('set-tgl-mulai').value;
  settings.tglSelesaiPKL = document.getElementById('set-tgl-selesai').value;
  settings.certNarasiTemplate = document.getElementById('set-cert-narasi').value.trim() || DEFAULT_NARASI_TEMPLATE;
  settings.cityDate = document.getElementById('set-city-date').value.trim();
  settings.kepsekName = document.getElementById('set-kepsek-name').value.trim();
  settings.kepsekNip = document.getElementById('set-kepsek-nip').value.trim();
  settings.signer2Role = document.getElementById('set-signer2-role').value.trim();
  settings.signer2Name = document.getElementById('set-signer2-name').value.trim();
  settings.signer2Nip = document.getElementById('set-signer2-nip').value.trim();

  settings.weightIndustri = w1;
  settings.weightLaporan = w2;
  settings.weightSidang = w3;
  settings.minSangatBaik = Number(document.getElementById('set-min-sb').value);
  settings.minBaik = Number(document.getElementById('set-min-b').value);
  settings.minCukup = Number(document.getElementById('set-min-c').value);
  settings.adminPassword = newPass;

  localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
  recalculateAllStudents();
  syncSignatureManagerUI();
  persistStudents(true);
  showToast('Pengaturan sekolah, password admin & sertifikat berhasil disimpan.', 'success');
}

// ==================== HELPERS ====================
function formatDateID(dateStr) {
  if (!dateStr) return '-';
  const months = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const parts = dateStr.split('-');
  if (parts.length === 3) {
    const y = parts[0];
    const m = parseInt(parts[1], 10) - 1;
    const d = String(parseInt(parts[2], 10)).padStart(2, '0');
    if (months[m]) return `${d} ${months[m]} ${y}`;
  }
  return dateStr;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function showToast(msg, type = 'info') {
  const container = document.getElementById('toast-container');
  const colors = {
    success: 'bg-emerald-600 text-white',
    error: 'bg-rose-600 text-white',
    info: 'bg-slate-800 text-white'
  };
  const el = document.createElement('div');
  el.className = `px-4 py-3 rounded-xl shadow-lg text-xs font-semibold flex items-center gap-2 pointer-events-auto transition-all ${colors[type] || colors.info}`;
  el.textContent = msg;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    setTimeout(() => el.remove(), 300);
  }, 3200);
}