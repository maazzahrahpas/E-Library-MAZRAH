import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  ChevronLeft,
  ChevronRight,
  Bookmark,
  Maximize,
  Minimize,
  Sun,
  Moon,
  Coffee,
  CheckCircle2,
  Sparkles,
  Share2,
  Clock,
  Flame,
  FileText,
  BookOpen,
  Eye,
  EyeOff,
  Columns2,
  Square,
  Info,
  Loader2
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { Book } from '../../types/library';
import { useLibrary } from '../../context/LibraryContext';
import { useAuth, DAILY_STREAK_MIN_MINUTES, getLocalDateString } from '../../context/AuthContext';
import { getGoogleDrivePreviewUrl, isGoogleDriveUrl } from '../../utils/fileUpload';

interface DigitalReaderModalProps {
  book: Book;
  onClose: () => void;
  onShareAchievement?: (book: Book) => void;
}

export const DigitalReaderModal: React.FC<DigitalReaderModalProps> = ({
  book,
  onClose,
  onShareAchievement
}) => {
  const { saveReadingProgress, readingHistory } = useLibrary();
  const { userProfile } = useAuth();

  const existingHistory = readingHistory.find((h) => h.bookId === book.id);
  const initialPage = existingHistory?.lastPage || 1;

  const [currentPage, setCurrentPage] = useState<number>(initialPage);
  const totalPages = book.pages || 150;
  const [fontSize, setFontSize] = useState<'normal' | 'large' | 'xlarge'>('normal');
  const [theme, setTheme] = useState<'light' | 'sepia' | 'dark'>('sepia');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isFocusMode, setIsFocusMode] = useState(false);
  const [isWidePdf, setIsWidePdf] = useState(false);
  const [showSynopsis, setShowSynopsis] = useState(false);
  const [bookmarks, setBookmarks] = useState<number[]>([1]);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [showCelebration, setShowCelebration] = useState(false);
  const [isIframeLoading, setIsIframeLoading] = useState(false);

  const hasUploadedPdf = book.format === 'pdf' && Boolean(book.fileUrl);
  const isDriveDocument = isGoogleDriveUrl(book.fileUrl);
  const [viewMode, setViewMode] = useState<'pdf' | 'text'>(hasUploadedPdf ? 'pdf' : 'text');
  const [pdfRenderUrl, setPdfRenderUrl] = useState<string | null>(null);

  const currentPageRef = useRef<number>(initialPage);
  const syncedMinutesRef = useRef<number>(0);
  const elapsedSecondsRef = useRef<number>(0);

  useEffect(() => {
    currentPageRef.current = currentPage;
  }, [currentPage]);

  // Resolve Google Drive preview embed URL or convert inline PDF Data URL to a clean Blob URL
  useEffect(() => {
    if (!hasUploadedPdf || !book.fileUrl) {
      setPdfRenderUrl(null);
      setIsIframeLoading(false);
      return;
    }

    setIsIframeLoading(true);

    if (isGoogleDriveUrl(book.fileUrl)) {
      const previewUrl = getGoogleDrivePreviewUrl(book.fileUrl) || book.fileUrl;
      setPdfRenderUrl(previewUrl);
      return;
    }

    if (!book.fileUrl.startsWith('data:')) {
      const cleanUrl = book.fileUrl.includes('#')
        ? book.fileUrl
        : `${book.fileUrl}#toolbar=0&navpanes=0&view=FitH`;
      setPdfRenderUrl(cleanUrl);
      return;
    }

    let objectUrl: string | null = null;
    try {
      const commaIdx = book.fileUrl.indexOf(',');
      const base64Part = commaIdx >= 0 ? book.fileUrl.slice(commaIdx + 1) : '';
      const binaryStr = window.atob(base64Part);
      const len = binaryStr.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        bytes[i] = binaryStr.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: 'application/pdf' });
      objectUrl = URL.createObjectURL(blob);
      setPdfRenderUrl(`${objectUrl}#toolbar=0&navpanes=0&view=FitH`);
    } catch {
      setPdfRenderUrl(book.fileUrl);
    }

    return () => {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [hasUploadedPdf, book.fileUrl]);

  // Real-time reading session timer: syncs elapsed whole minutes accurately every 60s
  useEffect(() => {
    if (!userProfile) return;

    const timer = window.setInterval(() => {
      elapsedSecondsRef.current += 1;
      setElapsedSeconds(elapsedSecondsRef.current);

      const wholeMinutesElapsed = Math.floor(elapsedSecondsRef.current / 60);
      if (wholeMinutesElapsed > syncedMinutesRef.current) {
        const delta = wholeMinutesElapsed - syncedMinutesRef.current;
        syncedMinutesRef.current = wholeMinutesElapsed;
        saveReadingProgress(book, currentPageRef.current, totalPages, delta);
      }
    }, 1000);

    return () => {
      window.clearInterval(timer);
    };
  }, [book.id, totalPages, userProfile?.uid]);

  const handleCloseReader = async () => {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
    if (userProfile) {
      const wholeMinutesElapsed = Math.floor(elapsedSecondsRef.current / 60);
      const unsyncedMinutes = wholeMinutesElapsed - syncedMinutesRef.current;
      const finalDelta =
        unsyncedMinutes > 0
          ? unsyncedMinutes
          : elapsedSecondsRef.current >= 30 && syncedMinutesRef.current === 0
          ? 1
          : 0;

      if (finalDelta > 0) {
        syncedMinutesRef.current += finalDelta;
        await saveReadingProgress(book, currentPageRef.current, totalPages, finalDelta);
      }
    }
    onClose();
  };

  const isBookmarked = bookmarks.includes(currentPage);

  const toggleBookmark = () => {
    if (isBookmarked) {
      setBookmarks(bookmarks.filter((p) => p !== currentPage));
    } else {
      setBookmarks([...bookmarks, currentPage]);
    }
  };

  const handlePageChange = (newPage: number) => {
    if (newPage < 1 || newPage > totalPages) return;
    setCurrentPage(newPage);
    currentPageRef.current = newPage;

    if (userProfile) {
      const wholeMinutesElapsed = Math.floor(elapsedSecondsRef.current / 60);
      const delta = Math.max(0, wholeMinutesElapsed - syncedMinutesRef.current);
      if (delta > 0) {
        syncedMinutesRef.current += delta;
      }
      saveReadingProgress(book, newPage, totalPages, delta);
    }

    if (newPage === totalPages && !showCelebration) {
      setShowCelebration(true);
      confetti({
        particleCount: 100,
        spread: 70,
        origin: { y: 0.6 }
      });
    }
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false)).catch(() => {});
    }
  };

  // Ambient reading studio palettes across Light, Paper/Sepia, and Night modes
  const stageBackdrop = {
    light: 'bg-[#F3F4F8]',
    sepia: 'bg-[#EFE5D1]',
    dark: 'bg-[#0F111A]'
  };

  const headerSurface = {
    light: 'bg-white/95 text-gray-800 border-gray-200',
    sepia: 'bg-[#FAF3E3]/95 text-[#3F3124] border-[#E4D5B7]',
    dark: 'bg-[#171926]/95 text-gray-100 border-gray-800'
  };

  const paperStyles = {
    light: 'bg-white text-gray-900 border-gray-200/90 shadow-xl',
    sepia: 'bg-[#FBF3E2] text-[#3B2E22] border-[#E6D5B8] shadow-xl',
    dark: 'bg-[#181B28] text-gray-100 border-gray-800 shadow-2xl'
  };

  const fontSizes = {
    normal: 'text-base sm:text-[17px] leading-[1.8]',
    large: 'text-lg sm:text-[19px] leading-[1.85]',
    xlarge: 'text-xl sm:text-[22px] leading-[1.9]'
  };

  const contentChapters = [
    {
      title: 'Mukadimah & Bismillah',
      text: `Bismillaahir-rahmaanir-rahiim. Segala puji bagi Allah SWT Tuhan semesta alam, Shalawat serta salam senantiasa tercurah kepada junjungan kita Nabi Muhammad SAW.\n\nBuku "${book.title}" ini diperuntukkan bagi segenap santri madrasah aliyah dan pembelajar yang bertekad memperdalam ilmu pengetahuan dan integritas moral (akhlakul karimah).\n\n"Bacalah dengan (menyebut) nama Tuhanmu yang menciptakan, Dia telah menciptakan manusia dari segumpal darah. Bacalah, dan Tuhanmulah Yang Mahamulia, Yang mengajar (manusia) dengan pena." (QS. Al-'Alaq: 1-4).`
    },
    {
      title: 'Bab I: Landasan dan Konsep Inti',
      text:
        book.contentSnippet ||
        book.synopsis ||
        `Pembahasan utama pada bab pertama mencakup dasar-dasar konseptual, dalil-dalil syar'i, serta aplikasi sains praktis.\n\nDi lingkungan MA Az Zahrah Pasuruan, penguasaan literasi bukan sekadar hafalan teoritis melainkan pembentukan karakter santri yang kritis, beradab, dan tanggap terhadap perkembangan zaman.\n\nSetiap bab dirancang sistematis dilengkapi studi kasus kontekstual pesisir Pasuruan dan tantangan era digital.`
    },
    {
      title: 'Bab II: Pendalaman Materi & Diskusi Ilmiah',
      text: `Pada bab kedua ini, pembaca diajak mengkaji lebih mendalam terkait metodologi analisis, perbandingan madzhab keilmuan, serta korelasi antara riset modern dan khazanah keislaman klasik.\n\nKeberhasilan belajar ditentukan oleh kontinuitas (istiqamah) dalam membaca dan merangkum intisari ilmu pengetahuan.`
    },
    {
      title: 'Bab III: Penerapan Praktis dalam Keseharian',
      text: `Ilmu tanpa amal laksana pohon tanpa buah. Santri MA Az Zahrah didorong untuk mengamalkan setiap wawasan yang diperoleh dalam kehidupan berasrama, di madrasah, dan di tengah masyarakat luas.\n\nIntegritas, kejernihan berpikir, dan sikap tawadhu' menjadi cerminan sejati generasi berilmu.`
    },
    {
      title: 'Penutup & Khatam Pembelajaran',
      text: `Alhamdulillah, Anda telah menyelesaikan rangkaian pembahasan dalam buku "${book.title}". Semoga ilmu yang diperoleh berkah, bermanfaat bagi agama, nusa, dan bangsa.\n\nSelamat atas ketuntasan membaca! Poin literasi telah ditambahkan ke akun madrasah Anda.`
    }
  ];

  const currentChapterIndex = Math.min(
    contentChapters.length - 1,
    Math.floor(((currentPage - 1) / Math.max(1, totalPages)) * contentChapters.length)
  );
  const currentChapter = contentChapters[currentChapterIndex];
  const progressPercent = Math.round((currentPage / Math.max(1, totalPages)) * 100);

  const todayStr = getLocalDateString();
  const isTodayProfile =
    userProfile?.lastReadDate === todayStr || userProfile?.lastLoginDate === todayStr;
  const savedTodayMinutes = isTodayProfile ? (userProfile?.todayMinutesRead || 0) : 0;
  const sessionUnsyncedSec = elapsedSeconds % 60;
  const sessionMins = Math.floor(elapsedSeconds / 60);
  const formatTimer = `${String(sessionMins).padStart(2, '0')}:${String(sessionUnsyncedSec).padStart(2, '0')}`;
  const streakCompletedToday = savedTodayMinutes >= DAILY_STREAK_MIN_MINUTES;

  const isViewingPdf = hasUploadedPdf && viewMode === 'pdf' && Boolean(pdfRenderUrl);

  return (
    <div className={`fixed inset-0 z-50 flex flex-col justify-between transition-colors duration-200 ${stageBackdrop[theme]}`}>
      {/* Thin Top Reading Progress Bar (Text Mode) */}
      {!isViewingPdf && !isFocusMode && (
        <div className="h-1 w-full bg-black/5 overflow-hidden shrink-0">
          <div
            className="h-full bg-gradient-to-r from-[#6546C7] to-[#4285F4] transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      )}

      {/* Top Reader Control Bar (Hidden in Focus Mode) */}
      {!isFocusMode && (
        <header
          className={`backdrop-blur-md border-b px-3 sm:px-5 py-2.5 flex items-center justify-between gap-2 shrink-0 transition-colors ${headerSurface[theme]}`}
        >
          {/* Left: Close + Title */}
          <div className="flex items-center gap-2.5 overflow-hidden min-w-0">
            <button
              onClick={handleCloseReader}
              className="p-2 rounded-xl hover:bg-black/5 transition-colors shrink-0"
              title="Tutup E-Reader"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="overflow-hidden min-w-0">
              <h2 className="text-xs sm:text-sm font-extrabold truncate">
                {book.title}
              </h2>
              <p className="text-[11px] opacity-70 truncate">
                {book.author} &bull; {isViewingPdf ? (isDriveDocument ? 'Baca Langsung Google Drive' : 'Dokumen E-Book') : currentChapter.title}
              </p>
            </div>
          </div>

          {/* Right: Daily Streak + Reader Comfort Controls */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            {userProfile && (
              <div
                className={`hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-xl text-[11px] font-bold border tabular-nums ${
                  streakCompletedToday
                    ? 'bg-emerald-500/10 text-emerald-700 border-emerald-500/30'
                    : 'bg-amber-500/10 text-amber-700 border-amber-500/30'
                }`}
                title="Progres Daily Reading Streak (minimal 15 menit hari ini)"
              >
                <Clock className="w-3.5 h-3.5" />
                <span>{formatTimer}</span>
                <span className="opacity-40">|</span>
                <Flame className={`w-3.5 h-3.5 ${streakCompletedToday ? 'text-emerald-600' : 'text-rose-500 fill-rose-500'}`} />
                <span>
                  {Math.min(savedTodayMinutes, DAILY_STREAK_MIN_MINUTES)}/{DAILY_STREAK_MIN_MINUTES} mnt
                </span>
              </div>
            )}

            {/* Switch between Embedded PDF & Text Summary Mode */}
            {hasUploadedPdf && pdfRenderUrl && (
              <div className="flex items-center bg-black/5 rounded-xl p-0.5 text-xs font-semibold">
                <button
                  onClick={() => setViewMode('pdf')}
                  className={`px-2.5 py-1.5 rounded-lg flex items-center gap-1 transition-all ${
                    viewMode === 'pdf'
                      ? 'bg-white text-purple-700 shadow-xs'
                      : 'opacity-70 hover:opacity-100'
                  }`}
                  title="Tampilkan Dokumen Asli"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Dokumen</span>
                </button>
                <button
                  onClick={() => setViewMode('text')}
                  className={`px-2.5 py-1.5 rounded-lg flex items-center gap-1 transition-all ${
                    viewMode === 'text'
                      ? 'bg-white text-purple-700 shadow-xs'
                      : 'opacity-70 hover:opacity-100'
                  }`}
                  title="Mode Ringkasan Teks"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Teks</span>
                </button>
              </div>
            )}

            {/* PDF Width Toggle (Standard vs Full Width) */}
            {isViewingPdf && (
              <button
                onClick={() => setIsWidePdf(!isWidePdf)}
                className="hidden sm:flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-black/5 hover:bg-black/10 transition-colors"
                title={isWidePdf ? 'Lebar Standar (Nyaman Dibaca)' : 'Lebar Penuh'}
              >
                {isWidePdf ? <Square className="w-3.5 h-3.5" /> : <Columns2 className="w-3.5 h-3.5" />}
                <span className="hidden xl:inline">{isWidePdf ? 'Standar' : 'Lebar'}</span>
              </button>
            )}

            {/* Text Mode Font Size Controls */}
            {!isViewingPdf && (
              <div className="flex items-center bg-black/5 rounded-xl p-0.5 text-xs font-semibold">
                <button
                  onClick={() => setFontSize('normal')}
                  className={`px-2 py-1 rounded-lg ${fontSize === 'normal' ? 'bg-white shadow-xs text-purple-700' : 'opacity-70'}`}
                  title="Huruf Standar"
                >
                  A
                </button>
                <button
                  onClick={() => setFontSize('large')}
                  className={`px-2 py-1 rounded-lg font-bold ${fontSize === 'large' ? 'bg-white shadow-xs text-purple-700' : 'opacity-70'}`}
                  title="Huruf Besar"
                >
                  A+
                </button>
                <button
                  onClick={() => setFontSize('xlarge')}
                  className={`px-2 py-1 rounded-lg font-extrabold ${fontSize === 'xlarge' ? 'bg-white shadow-xs text-purple-700' : 'opacity-70'}`}
                  title="Huruf Ekstra Besar"
                >
                  A++
                </button>
              </div>
            )}

            {/* Reading Comfort Theme Selector */}
            <div className="flex items-center bg-black/5 rounded-xl p-0.5">
              <button
                onClick={() => setTheme('light')}
                className={`p-1.5 rounded-lg transition-colors ${theme === 'light' ? 'bg-white text-amber-600 shadow-xs' : 'opacity-65 hover:opacity-100'}`}
                title="Tema Terang"
              >
                <Sun className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setTheme('sepia')}
                className={`p-1.5 rounded-lg transition-colors ${theme === 'sepia' ? 'bg-[#F5E6C8] text-amber-900 shadow-xs' : 'opacity-65 hover:opacity-100'}`}
                title="Tema Kertas Lembut (Nyaman di Mata)"
              >
                <Coffee className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setTheme('dark')}
                className={`p-1.5 rounded-lg transition-colors ${theme === 'dark' ? 'bg-gray-800 text-amber-300 shadow-xs' : 'opacity-65 hover:opacity-100'}`}
                title="Tema Malam"
              >
                <Moon className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Bookmark (Text Mode) */}
            {!isViewingPdf && (
              <button
                onClick={toggleBookmark}
                className={`p-2 rounded-xl text-xs font-semibold flex items-center gap-1 transition-all ${
                  isBookmarked ? 'bg-amber-500/20 text-amber-700' : 'hover:bg-black/5 opacity-80'
                }`}
                title="Tandai Halaman (Bookmark)"
              >
                <Bookmark className={`w-4 h-4 ${isBookmarked ? 'fill-amber-500 text-amber-500' : ''}`} />
              </button>
            )}

            {/* Synopsis Quick Drawer */}
            {book.synopsis && (
              <button
                onClick={() => setShowSynopsis(!showSynopsis)}
                className={`p-2 rounded-xl transition-colors ${
                  showSynopsis ? 'bg-purple-600 text-white' : 'hover:bg-black/5 opacity-80'
                }`}
                title="Lihat Ringkasan Buku"
              >
                <Info className="w-4 h-4" />
              </button>
            )}

            {/* Distraction-Free Focus Mode */}
            <button
              onClick={() => setIsFocusMode(true)}
              className="px-2.5 py-1.5 rounded-xl bg-purple-600/10 hover:bg-purple-600/20 text-purple-700 text-xs font-bold flex items-center gap-1 transition-colors"
              title="Mode Fokus (Sembunyikan menu atas agar halaman buku lebih luas)"
            >
              <Eye className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Fokus</span>
            </button>

            {/* Fullscreen Button */}
            <button
              onClick={toggleFullscreen}
              className="p-2 rounded-xl hover:bg-black/5 opacity-80 hidden sm:block"
              title="Layar Penuh"
            >
              {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
            </button>
          </div>
        </header>
      )}

      {/* Optional Quick Synopsis Popover */}
      {showSynopsis && !isFocusMode && (
        <div className="bg-white/95 backdrop-blur-md border-b border-purple-100 px-4 sm:px-8 py-3 text-xs text-gray-700 flex items-start justify-between gap-4 shrink-0">
          <div className="max-w-4xl">
            <span className="font-bold text-purple-900">Ikhtisar Buku: </span>
            <span className="leading-relaxed">{book.synopsis}</span>
          </div>
          <button
            onClick={() => setShowSynopsis(false)}
            className="text-gray-400 hover:text-gray-700 shrink-0 font-bold"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Main Reading Stage */}
      <main
        className={`flex-1 overflow-y-auto flex justify-center ${
          isViewingPdf
            ? isFocusMode
              ? 'p-1 sm:p-2 items-stretch'
              : 'p-2 sm:p-4 md:p-5 items-stretch'
            : 'p-4 sm:p-8 items-start sm:items-center'
        }`}
      >
        {isViewingPdf && pdfRenderUrl ? (
          <div
            className={`w-full flex-1 flex flex-col rounded-2xl overflow-hidden border relative transition-all duration-200 ${
              isWidePdf || isFocusMode ? 'max-w-7xl' : 'max-w-5xl'
            } ${
              theme === 'dark'
                ? 'bg-[#181B28] border-gray-800 shadow-2xl'
                : theme === 'sepia'
                ? 'bg-[#FBF3E2] border-[#DFCFAF] shadow-xl'
                : 'bg-white border-gray-200 shadow-xl'
            }`}
          >
            {isIframeLoading && (
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-white/85 backdrop-blur-xs text-gray-700 pointer-events-none">
                <Loader2 className="w-8 h-8 text-[#6546C7] animate-spin" />
                <div className="text-center px-4">
                  <p className="text-sm font-bold text-gray-900">Menyiapkan Halaman E-Book...</p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Anda dapat langsung membaca di layar tanpa mengunduh file
                  </p>
                </div>
              </div>
            )}

            <iframe
              src={pdfRenderUrl}
              title={book.title}
              allow="autoplay"
              onLoad={() => setIsIframeLoading(false)}
              className="w-full h-full flex-1 min-h-[76vh] border-0 bg-white"
            />
          </div>
        ) : (
          <div
            className={`w-full max-w-3xl min-h-[540px] rounded-2xl p-6 sm:p-12 border transition-all flex flex-col justify-between ${paperStyles[theme]}`}
          >
            {/* Chapter Header */}
            <div className="border-b pb-4 mb-6 border-current/15 flex items-center justify-between">
              <span className="text-xs uppercase tracking-widest font-bold opacity-65">
                {book.category} &bull; MA AZ ZAHRAH
              </span>
              <span className="text-xs font-semibold opacity-65 tabular-nums">
                Hal {currentPage} dari {totalPages}
              </span>
            </div>

            {/* Book Content */}
            <div className="flex-1 space-y-5 max-w-[65ch] mx-auto w-full">
              <h3 className="text-xl sm:text-2xl font-black tracking-tight">
                {currentChapter.title}
              </h3>
              <div className={`space-y-4 whitespace-pre-line font-serif ${fontSizes[fontSize]}`}>
                {currentChapter.text}
              </div>
            </div>

            {/* Chapter Footer */}
            <div className="pt-6 border-t border-current/15 mt-8 flex items-center justify-between text-xs opacity-60 tabular-nums">
              <span>E-Library MAZRAH Pasuruan</span>
              <span>Kemajuan: {progressPercent}%</span>
            </div>
          </div>
        )}
      </main>

      {/* Subtle Floating Control Pill when in Focus Mode */}
      {isFocusMode && (
        <div className="fixed bottom-4 right-4 z-60 flex items-center gap-2 bg-gray-900/90 backdrop-blur-md text-white px-3.5 py-2 rounded-2xl shadow-2xl border border-white/15 text-xs">
          {userProfile && (
            <span className="flex items-center gap-1.5 font-bold tabular-nums pr-2 border-r border-white/20">
              <Flame className={`w-3.5 h-3.5 ${streakCompletedToday ? 'text-emerald-400' : 'text-amber-400'}`} />
              <span>{formatTimer}</span>
            </span>
          )}
          <button
            onClick={() => setIsFocusMode(false)}
            className="flex items-center gap-1.5 font-bold text-purple-200 hover:text-white transition-colors"
          >
            <EyeOff className="w-3.5 h-3.5" />
            <span>Tampilkan Menu</span>
          </button>
          <button
            onClick={handleCloseReader}
            className="ml-1 p-1 rounded-lg bg-white/10 hover:bg-rose-500 transition-colors"
            title="Tutup Reader"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Khatam Celebration Overlay */}
      {showCelebration && (
        <div className="absolute inset-0 z-60 bg-black/60 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full text-center space-y-4 shadow-2xl animate-in zoom-in-95">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-amber-400 to-orange-500 text-white flex items-center justify-center mx-auto shadow-lg shadow-amber-400/30">
              <Sparkles className="w-8 h-8" />
            </div>
            <h3 className="text-2xl font-black text-gray-900">
              Alhamdulillah, Khatam!
            </h3>
            <p className="text-xs sm:text-sm text-gray-600">
              Selamat, kamu telah menyelesaikan membaca buku <strong>&quot;{book.title}&quot;</strong>. Terus pertahankan semangat literasi santri MA Az Zahrah!
            </p>

            <div className="bg-amber-50 rounded-2xl p-3 border border-amber-200 text-xs font-bold text-amber-900 flex items-center justify-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>+50 Poin Literasi & Lencana Terbuka!</span>
            </div>

            <div className="flex gap-2 pt-2">
              {onShareAchievement && (
                <button
                  onClick={() => {
                    setShowCelebration(false);
                    onShareAchievement(book);
                  }}
                  className="flex-1 py-2.5 px-4 bg-[#6546C7] hover:bg-purple-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-md transition-colors"
                >
                  <Share2 className="w-4 h-4" />
                  <span>Bagikan Prestasi</span>
                </button>
              )}
              <button
                onClick={() => setShowCelebration(false)}
                className="py-2.5 px-4 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold transition-colors"
              >
                Lanjut Membaca
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Navigation & Page Slider (Shown only in Text Mode so PDFs get maximum reading height) */}
      {!isViewingPdf && !isFocusMode && (
        <footer
          className={`backdrop-blur-md border-t px-4 py-3 flex items-center justify-between gap-4 shrink-0 transition-colors ${headerSurface[theme]}`}
        >
          <button
            onClick={() => handlePageChange(currentPage - 1)}
            disabled={currentPage <= 1}
            className="px-3 sm:px-4 py-2 bg-black/5 hover:bg-black/10 disabled:opacity-40 rounded-xl text-xs font-bold flex items-center gap-1 transition-all"
          >
            <ChevronLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Sebelumnya</span>
          </button>

          <div className="flex-1 max-w-md flex items-center gap-3">
            <input
              type="range"
              min={1}
              max={totalPages}
              value={currentPage}
              onChange={(e) => handlePageChange(Number(e.target.value))}
              className="w-full accent-[#6546C7] h-2 bg-black/10 rounded-lg cursor-pointer"
            />
            <span className="text-xs font-bold shrink-0 min-w-[65px] text-right tabular-nums">
              {currentPage} / {totalPages}
            </span>
          </div>

          <button
            onClick={() => handlePageChange(currentPage + 1)}
            disabled={currentPage >= totalPages}
            className="px-3 sm:px-4 py-2 bg-[#6546C7] hover:bg-purple-700 disabled:opacity-40 text-white rounded-xl text-xs font-bold flex items-center gap-1 transition-all shadow-xs"
          >
            <span className="hidden sm:inline">Selanjutnya</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </footer>
      )}
    </div>
  );
};
