import React, { useState, useRef } from 'react';
import {
  BookOpen,
  Plus,
  Search,
  Edit3,
  Trash2,
  Download,
  Upload,
  X,
  Star,
  Image as ImageIcon,
  FileText,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Link2,
  HardDrive
} from 'lucide-react';
import { useLibrary } from '../../context/LibraryContext';
import { Book } from '../../types/library';
import {
  compressCoverImage,
  uploadPdfFile,
  formatFileSize,
  extractGoogleDriveFileId,
  getGoogleDrivePreviewUrl,
  isGoogleDriveUrl
} from '../../utils/fileUpload';

export const BookManagement: React.FC = () => {
  const { books, categories, addBook, updateBook, deleteBook } = useLibrary();

  const [search, setSearch] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingBook, setEditingBook] = useState<Book | null>(null);

  // Form states
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [publisher, setPublisher] = useState('');
  const [year, setYear] = useState(2025);
  const [isbn, setIsbn] = useState('');
  const [category, setCategory] = useState(categories[0]?.name || 'Fikih & Ushul Fikih');
  const [pages, setPages] = useState(150);
  const [format, setFormat] = useState<'pdf' | 'physical'>('pdf');
  const [classLevel, setClassLevel] = useState<'Semua' | 'X' | 'XI' | 'XII'>('Semua');
  const [totalCopies, setTotalCopies] = useState(10);
  const [coverUrl, setCoverUrl] = useState('');
  const [pdfSourceType, setPdfSourceType] = useState<'gdrive' | 'upload'>('gdrive');
  const [gdriveUrl, setGdriveUrl] = useState('');
  const [fileUrl, setFileUrl] = useState('');
  const [pdfFileName, setPdfFileName] = useState('');
  const [pdfFileSize, setPdfFileSize] = useState<number | undefined>(undefined);
  const [synopsis, setSynopsis] = useState('');

  // Upload & feedback states
  const [isUploadingCover, setIsUploadingCover] = useState(false);
  const [isUploadingPdf, setIsUploadingPdf] = useState(false);
  const [pdfUploadProgress, setPdfUploadProgress] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const coverInputRef = useRef<HTMLInputElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);

  const filteredBooks = books.filter((b) => {
    const q = search.toLowerCase();
    return (
      !search ||
      b.title.toLowerCase().includes(q) ||
      b.author.toLowerCase().includes(q) ||
      b.category.toLowerCase().includes(q)
    );
  });

  const resetUploadInputs = () => {
    if (coverInputRef.current) coverInputRef.current.value = '';
    if (pdfInputRef.current) pdfInputRef.current.value = '';
  };

  const handleOpenAdd = () => {
    setEditingBook(null);
    setTitle('');
    setAuthor('');
    setPublisher('MA Az Zahrah Pasuruan Press');
    setYear(2025);
    setIsbn('978-623-');
    setCategory(categories[0]?.name || 'Fikih & Ushul Fikih');
    setPages(180);
    setFormat('pdf');
    setClassLevel('Semua');
    setTotalCopies(10);
    setCoverUrl('');
    setPdfSourceType('gdrive');
    setGdriveUrl('');
    setFileUrl('');
    setPdfFileName('');
    setPdfFileSize(undefined);
    setSynopsis('');
    setFormError(null);
    setPdfUploadProgress(0);
    resetUploadInputs();
    setShowAddModal(true);
  };

  const handleOpenEdit = (book: Book) => {
    setEditingBook(book);
    setTitle(book.title);
    setAuthor(book.author);
    setPublisher(book.publisher);
    setYear(book.year);
    setIsbn(book.isbn || '');
    setCategory(book.category);
    setPages(book.pages);
    setFormat(book.format === 'physical' ? 'physical' : 'pdf');
    setClassLevel(book.classLevel);
    setTotalCopies(book.totalCopies);
    setCoverUrl(book.coverUrl || '');

    const existingUrl = book.fileUrl || '';
    if (isGoogleDriveUrl(existingUrl)) {
      setPdfSourceType('gdrive');
      setGdriveUrl(existingUrl);
      setFileUrl('');
      setPdfFileName(book.pdfFileName || 'E-Book Google Drive');
      setPdfFileSize(undefined);
    } else {
      setPdfSourceType(existingUrl ? 'upload' : 'gdrive');
      setGdriveUrl('');
      setFileUrl(existingUrl);
      setPdfFileName(book.pdfFileName || (existingUrl ? 'Dokumen E-Book.pdf' : ''));
      setPdfFileSize(book.pdfFileSize);
    }

    setSynopsis(book.synopsis || '');
    setFormError(null);
    setPdfUploadProgress(0);
    resetUploadInputs();
    setShowAddModal(true);
  };

  const handleCoverFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFormError(null);
    setIsUploadingCover(true);
    try {
      const compressedDataUrl = await compressCoverImage(file);
      setCoverUrl(compressedDataUrl);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal memproses foto sampul.');
    } finally {
      setIsUploadingCover(false);
    }
  };

  const handlePdfFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFormError(null);
    setIsUploadingPdf(true);
    setPdfUploadProgress(10);
    try {
      const uploaded = await uploadPdfFile(file, (pct) => setPdfUploadProgress(pct));
      setFileUrl(uploaded.fileUrl);
      setPdfFileName(uploaded.fileName);
      setPdfFileSize(uploaded.fileSize);
      if (!title.trim()) {
        const cleanTitle = file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim();
        if (cleanTitle) setTitle(cleanTitle);
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal mengunggah file PDF.');
      if (pdfInputRef.current) pdfInputRef.current.value = '';
    } finally {
      setIsUploadingPdf(false);
    }
  };

  const handleRemovePdf = () => {
    setFileUrl('');
    setPdfFileName('');
    setPdfFileSize(undefined);
    setPdfUploadProgress(0);
    if (pdfInputRef.current) pdfInputRef.current.value = '';
  };

  const detectedDriveId = extractGoogleDriveFileId(gdriveUrl);
  const normalizedDrivePreviewUrl = getGoogleDrivePreviewUrl(gdriveUrl);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!title.trim() || !author.trim()) {
      setFormError('Judul buku dan nama penulis wajib diisi.');
      return;
    }

    if (!coverUrl) {
      setFormError('Harap unggah foto cover buku terlebih dahulu.');
      return;
    }

    if (isUploadingCover || isUploadingPdf) {
      setFormError('Tunggu hingga proses unggah foto atau file PDF selesai.');
      return;
    }

    let resolvedFileUrl = '';
    let resolvedFileName = '';
    let resolvedFileSize: number | undefined = undefined;

    if (format === 'pdf') {
      if (pdfSourceType === 'gdrive') {
        const trimmedDrive = gdriveUrl.trim();
        if (!trimmedDrive) {
          if (!editingBook) {
            setFormError('Harap masukkan link file PDF Google Drive, atau beralih ke tab Upload PDF.');
            return;
          }
        } else {
          if (/drive\.google\.com\/drive\/folders\//i.test(trimmedDrive)) {
            setFormError('Link yang dimasukkan adalah link folder. Harap salin link langsung ke file PDF-nya di Google Drive.');
            return;
          }
          const previewUrl = getGoogleDrivePreviewUrl(trimmedDrive);
          if (!previewUrl) {
            setFormError('Format link Google Drive tidak valid. Pastikan Anda menempel link file (contoh: https://drive.google.com/file/d/.../view).');
            return;
          }
          resolvedFileUrl = previewUrl;
          resolvedFileName = 'E-Book Google Drive';
        }
      } else {
        if (!fileUrl && !editingBook) {
          setFormError('Untuk sumber Upload PDF, harap unggah file PDF terlebih dahulu atau gunakan Link Google Drive.');
          return;
        }
        resolvedFileUrl = fileUrl;
        resolvedFileName = pdfFileName;
        resolvedFileSize = pdfFileSize;
      }
    }

    setIsSubmitting(true);
    try {
      if (editingBook) {
        const diff = totalCopies - editingBook.totalCopies;
        const nextAvailable = Math.max(0, Math.min(totalCopies, editingBook.availableCopies + diff));
        await updateBook(editingBook.id, {
          title: title.trim(),
          author: author.trim(),
          publisher: publisher.trim(),
          year,
          isbn: isbn.trim(),
          category,
          pages,
          format,
          classLevel,
          totalCopies,
          availableCopies: nextAvailable,
          coverUrl,
          fileUrl: format === 'pdf' ? resolvedFileUrl : '',
          pdfFileName: format === 'pdf' ? resolvedFileName : '',
          pdfFileSize: format === 'pdf' ? resolvedFileSize : undefined,
          synopsis: synopsis.trim()
        });
      } else {
        await addBook({
          title: title.trim(),
          author: author.trim(),
          publisher: publisher.trim(),
          year,
          isbn: isbn.trim(),
          category,
          pages,
          format,
          classLevel,
          availableCopies: totalCopies,
          totalCopies,
          coverUrl,
          ...(format === 'pdf' && resolvedFileUrl
            ? {
                fileUrl: resolvedFileUrl,
                pdfFileName: resolvedFileName,
                ...(resolvedFileSize ? { pdfFileSize: resolvedFileSize } : {})
              }
            : {}),
          synopsis: synopsis.trim(),
          rating: 5.0,
          reviewCount: 0,
          readsCount: 0
        });
      }
      setShowAddModal(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan data buku.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (bookId: string) => {
    if (confirm('Apakah Anda yakin ingin menghapus buku ini dari katalog?')) {
      await deleteBook(bookId);
    }
  };

  const exportCSV = () => {
    const headers = 'ID,Judul,Penulis,Kategori,Tahun,ISBN,Jumlah Eksemplar,Tersedia\n';
    const rows = books
      .map(
        (b) =>
          `"${b.id}","${b.title}","${b.author}","${b.category}",${b.year},"${b.isbn || ''}",${b.totalCopies},${b.availableCopies}`
      )
      .join('\n');
    const blob = new Blob([headers + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `katalog_buku_mazrah_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6 pb-16">
      {/* Header */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-gray-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-50 text-purple-700 text-xs font-bold border border-purple-200">
            <BookOpen className="w-3.5 h-3.5" />
            <span>Manajemen Inventaris Koleksi</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight mt-1">
            Koleksi Buku & E-Book
          </h1>
          <p className="text-xs sm:text-sm text-gray-500">
            Tambah koleksi dengan unggah foto sampul, link PDF Google Drive (ukuran besar), atau upload PDF langsung
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={exportCSV}
            className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold rounded-xl flex items-center gap-1.5 transition-colors min-h-[42px]"
          >
            <Download className="w-4 h-4" />
            <span>Ekspor CSV</span>
          </button>
          <button
            onClick={handleOpenAdd}
            className="px-4 py-2.5 bg-[#6546C7] hover:bg-purple-700 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-md transition-colors min-h-[42px]"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Buku Baru</span>
          </button>
        </div>
      </div>

      {/* Search Input */}
      <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-gray-200/80 shadow-xs">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Cari berdasarkan judul, penulis, kategori..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2.5 bg-gray-50 text-xs sm:text-sm rounded-xl border border-gray-200 focus:outline-hidden focus:ring-2 focus:ring-purple-400"
          />
        </div>
      </div>

      {/* Mobile Book Cards (Phones < 640px) */}
      <div className="sm:hidden space-y-3">
        {filteredBooks.map((book) => {
          const isDriveSource = isGoogleDriveUrl(book.fileUrl);
          return (
            <div
              key={book.id}
              className="bg-white rounded-2xl p-4 border border-gray-200 shadow-xs space-y-3 text-xs"
            >
              <div className="flex items-start gap-3">
                <img
                  src={book.coverUrl}
                  alt={book.title}
                  className="w-14 h-20 object-cover rounded-xl shadow-xs shrink-0 bg-gray-100"
                />
                <div className="flex-1 min-w-0 space-y-1">
                  <p className="font-bold text-sm text-gray-900 line-clamp-2 leading-snug">
                    {book.title}
                  </p>
                  <p className="text-[11px] text-gray-500 truncate">{book.author}</p>
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <span className="px-2 py-0.5 rounded bg-purple-50 text-purple-700 font-bold text-[10px]">
                      {book.category}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        book.format === 'pdf' ? 'bg-blue-100 text-blue-700' : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {book.format === 'pdf'
                        ? isDriveSource
                          ? 'E-Book Drive'
                          : 'E-Book PDF'
                        : 'Buku Fisik'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-gray-100 text-[11px] text-gray-600">
                <span>
                  Stok: <strong className="text-gray-900">{book.availableCopies}/{book.totalCopies}</strong> &bull; Kelas {book.classLevel}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => handleOpenEdit(book)}
                    className="px-3 py-2 bg-purple-50 hover:bg-purple-100 text-[#6546C7] font-bold rounded-xl flex items-center gap-1 min-h-[38px]"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                  <button
                    onClick={() => handleDelete(book.id)}
                    className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold rounded-xl flex items-center gap-1 min-h-[38px]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Tablet & Desktop Books Table */}
      <div className="hidden sm:block bg-white rounded-3xl border border-gray-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-gray-50/80 border-b border-gray-200 text-gray-500 font-bold uppercase tracking-wider text-[11px]">
                <th className="p-4">Buku & Cover</th>
                <th className="p-4">Kategori & Kelas</th>
                <th className="p-4">Penerbit & Tahun</th>
                <th className="p-4">Format</th>
                <th className="p-4">Eksemplar</th>
                <th className="p-4">Rating</th>
                <th className="p-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredBooks.map((book) => {
                const isDriveSource = isGoogleDriveUrl(book.fileUrl);
                return (
                  <tr key={book.id} className="hover:bg-purple-50/20 transition-colors">
                    <td className="p-4">
                      <div className="flex items-center gap-3">
                        <img
                          src={book.coverUrl}
                          alt={book.title}
                          className="w-10 h-14 object-cover rounded-lg shadow-xs shrink-0 bg-gray-100"
                        />
                        <div className="max-w-xs">
                          <p className="font-bold text-gray-900 line-clamp-2">{book.title}</p>
                          <p className="text-[11px] text-gray-500">{book.author}</p>
                        </div>
                      </div>
                    </td>

                    <td className="p-4">
                      <span className="font-semibold text-gray-800">{book.category}</span>
                      <div className="text-[10px] text-purple-700 font-bold">Kelas {book.classLevel}</div>
                    </td>

                    <td className="p-4 text-gray-600">
                      <div>{book.publisher}</div>
                      <div className="text-[11px] text-gray-400">{book.year}</div>
                    </td>

                    <td className="p-4">
                      <div className="flex flex-col items-start gap-1">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            book.format === 'pdf' ? 'bg-blue-100 text-blue-700' : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {book.format === 'pdf' ? 'E-Book PDF' : 'Cetak Fisik'}
                        </span>
                        {book.format === 'pdf' && book.fileUrl && (
                          <span className="text-[10px] text-emerald-700 font-semibold flex items-center gap-1">
                            {isDriveSource ? (
                              <>
                                <HardDrive className="w-3 h-3" />
                                <span>Google Drive</span>
                              </>
                            ) : (
                              <>
                                <FileText className="w-3 h-3" />
                                <span>PDF Terunggah</span>
                              </>
                            )}
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="p-4">
                      <div className="font-bold text-gray-800">
                        {book.availableCopies} / {book.totalCopies}
                      </div>
                      <div className="text-[10px] text-gray-400">Tersedia di rak</div>
                    </td>

                    <td className="p-4">
                      <div className="flex items-center gap-1 font-bold text-amber-500">
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                        <span>{book.rating}</span>
                      </div>
                    </td>

                    <td className="p-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => handleOpenEdit(book)}
                          className="p-1.5 text-gray-500 hover:text-purple-700 hover:bg-purple-50 rounded-lg transition-colors"
                          title="Sunting Buku"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(book.id)}
                          className="p-1.5 text-gray-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                          title="Hapus Buku"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Book Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-xl w-full p-4 sm:p-6 shadow-2xl border border-gray-100 space-y-4 max-h-[92dvh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <h3 className="font-bold text-base text-gray-900">
                {editingBook ? 'Sunting Data Buku' : 'Tambah Buku Baru'}
              </h3>
              <button
                onClick={() => setShowAddModal(false)}
                className="p-2 text-gray-400 hover:text-gray-700 rounded-xl min-w-[38px] min-h-[38px] flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-gray-700 mb-1">Judul Buku:</label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Fiqih Muamalah Kontemporer"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-purple-400"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Penulis:</label>
                  <input
                    type="text"
                    required
                    placeholder="Nama pengarang"
                    value={author}
                    onChange={(e) => setAuthor(e.target.value)}
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-purple-400"
                  />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Penerbit:</label>
                  <input
                    type="text"
                    value={publisher}
                    onChange={(e) => setPublisher(e.target.value)}
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-purple-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Kategori:</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:outline-hidden"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Tingkat Kelas:</label>
                  <select
                    value={classLevel}
                    onChange={(e) => setClassLevel(e.target.value as 'Semua' | 'X' | 'XI' | 'XII')}
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:outline-hidden"
                  >
                    <option value="Semua">Semua Kelas</option>
                    <option value="X">Kelas X</option>
                    <option value="XI">Kelas XI</option>
                    <option value="XII">Kelas XII</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Jenis Koleksi:</label>
                  <select
                    value={format}
                    onChange={(e) => setFormat(e.target.value as 'pdf' | 'physical')}
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:outline-hidden font-semibold text-purple-900"
                  >
                    <option value="pdf">E-Book PDF</option>
                    <option value="physical">Buku Fisik (Di Perpustakaan)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Tahun Terbit:</label>
                  <input
                    type="number"
                    value={year}
                    onChange={(e) => setYear(Number(e.target.value))}
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Jumlah Halaman:</label>
                  <input
                    type="number"
                    value={pages}
                    onChange={(e) => setPages(Number(e.target.value))}
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Total Eksemplar:</label>
                  <input
                    type="number"
                    min={1}
                    value={totalCopies}
                    onChange={(e) => setTotalCopies(Number(e.target.value))}
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl"
                  />
                </div>
              </div>

              {/* Cover Photo Upload (Tanpa URL) */}
              <div className="p-4 rounded-2xl bg-purple-50/50 border border-purple-200/80 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-gray-800 flex items-center gap-1.5">
                    <ImageIcon className="w-4 h-4 text-[#6546C7]" />
                    <span>
                      {format === 'physical'
                        ? 'Foto Cover Buku Fisik (Wajib Unggah Foto):'
                        : 'Foto Cover E-Book (Unggah Foto):'}
                    </span>
                  </label>
                  {coverUrl && (
                    <button
                      type="button"
                      onClick={() => coverInputRef.current?.click()}
                      className="text-[11px] font-bold text-[#6546C7] hover:underline"
                    >
                      Ganti Foto
                    </button>
                  )}
                </div>

                <input
                  ref={coverInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleCoverFileChange}
                  className="hidden"
                />

                {coverUrl ? (
                  <div className="flex items-center gap-4 bg-white p-3 rounded-xl border border-purple-100">
                    <img
                      src={coverUrl}
                      alt="Pratinjau Cover Buku"
                      className="w-16 h-22 object-cover rounded-lg border border-gray-200 shadow-xs shrink-0"
                    />
                    <div className="flex-1 space-y-1">
                      <p className="font-bold text-emerald-700 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Foto Cover Siap Disimpan</span>
                      </p>
                      <p className="text-[11px] text-gray-500">
                        Foto sampul otomatis dioptimalkan agar tampil cepat untuk seluruh santri.
                      </p>
                      <button
                        type="button"
                        onClick={() => coverInputRef.current?.click()}
                        className="mt-1 inline-flex items-center gap-1.5 px-3 py-1.5 bg-purple-100 hover:bg-purple-200 text-purple-800 font-bold rounded-lg transition-colors"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Unggah Ulang Foto</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={isUploadingCover}
                    onClick={() => coverInputRef.current?.click()}
                    className="w-full py-5 px-4 border-2 border-dashed border-purple-300 hover:border-[#6546C7] bg-white hover:bg-purple-50/40 rounded-xl flex flex-col items-center justify-center gap-2 transition-colors text-center"
                  >
                    {isUploadingCover ? (
                      <>
                        <Loader2 className="w-6 h-6 text-[#6546C7] animate-spin" />
                        <span className="font-bold text-purple-900">Memproses foto sampul...</span>
                      </>
                    ) : (
                      <>
                        <div className="w-10 h-10 rounded-full bg-purple-100 text-[#6546C7] flex items-center justify-center">
                          <Upload className="w-5 h-5" />
                        </div>
                        <div>
                          <p className="font-bold text-gray-800">
                            Klik untuk Unggah Foto Cover Buku
                          </p>
                          <p className="text-[11px] text-gray-500 mt-0.5">
                            Ambil foto langsung atau pilih gambar JPG / PNG / WebP dari perangkat Anda
                          </p>
                        </div>
                      </>
                    )}
                  </button>
                )}
              </div>

              {/* PDF Source Selector: Google Drive Link (Large Files) OR Direct File Upload */}
              {format === 'pdf' ? (
                <div className="p-4 rounded-2xl bg-blue-50/60 border border-blue-200/80 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <label className="font-bold text-gray-800 flex items-center gap-1.5">
                      <FileText className="w-4 h-4 text-blue-600" />
                      <span>Sumber File E-Book PDF:</span>
                    </label>

                    <div className="inline-flex bg-white p-1 rounded-xl border border-blue-200/80 shadow-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setPdfSourceType('gdrive');
                          setFormError(null);
                        }}
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                          pdfSourceType === 'gdrive'
                            ? 'bg-[#4285F4] text-white shadow-xs'
                            : 'text-gray-600 hover:bg-gray-50'
                        }`}
                      >
                        <HardDrive className="w-3.5 h-3.5" />
                        <span>Link Google Drive</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPdfSourceType('upload');
                          setFormError(null);
                        }}
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                          pdfSourceType === 'upload'
                            ? 'bg-[#6546C7] text-white shadow-xs'
                            : 'text-gray-600 hover:bg-gray-50'
                        }`}
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Upload PDF</span>
                      </button>
                    </div>
                  </div>

                  {pdfSourceType === 'gdrive' ? (
                    <div className="space-y-2.5 bg-white p-3.5 rounded-xl border border-blue-200/70">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-blue-950 flex items-center gap-1.5">
                          <Link2 className="w-3.5 h-3.5 text-blue-600" />
                          <span>Tautan File PDF Google Drive (Cocok untuk File Besar)</span>
                        </span>
                      </div>
                      <input
                        type="url"
                        placeholder="Tempel link Google Drive, contoh: https://drive.google.com/file/d/.../view"
                        value={gdriveUrl}
                        onChange={(e) => setGdriveUrl(e.target.value)}
                        className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-400"
                      />

                      {gdriveUrl.trim() && (
                        normalizedDrivePreviewUrl && detectedDriveId ? (
                          <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-2">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                            <div className="text-[11px]">
                              <p className="font-bold">Link Google Drive Valid (ID: {detectedDriveId.slice(0, 12)}...)</p>
                              <p className="opacity-90">Otomatis ditampilkan langsung di E-Reader tanpa perlu download file.</p>
                            </div>
                          </div>
                        ) : (
                          <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 flex items-center gap-2 text-[11px]">
                            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                            <span>Pastikan link mengarah ke file PDF Google Drive (bukan link folder).</span>
                          </div>
                        )
                      )}

                      <p className="text-[11px] text-gray-500 leading-relaxed">
                        Tips: Di Google Drive, klik kanan file PDF → <strong>Bagikan (Share)</strong> → ubah akses menjadi <strong>&quot;Siapa saja yang memiliki link (Pelihat / Viewer)&quot;</strong>, lalu salin dan tempel link di sini.
                      </p>
                    </div>
                  ) : (
                    <>
                      <input
                        ref={pdfInputRef}
                        type="file"
                        accept="application/pdf,.pdf"
                        onChange={handlePdfFileChange}
                        className="hidden"
                      />

                      {isUploadingPdf ? (
                        <div className="bg-white p-4 rounded-xl border border-blue-200 space-y-2">
                          <div className="flex items-center justify-between font-bold text-blue-900">
                            <span className="flex items-center gap-2">
                              <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                              <span>Mengunggah file PDF...</span>
                            </span>
                            <span>{pdfUploadProgress}%</span>
                          </div>
                          <div className="w-full bg-blue-100 h-2 rounded-full overflow-hidden">
                            <div
                              className="bg-blue-600 h-full transition-all duration-300"
                              style={{ width: `${pdfUploadProgress}%` }}
                            />
                          </div>
                        </div>
                      ) : fileUrl ? (
                        <div className="bg-white p-3.5 rounded-xl border border-blue-200 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 overflow-hidden">
                            <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                              <FileText className="w-5 h-5" />
                            </div>
                            <div className="overflow-hidden">
                              <p className="font-bold text-gray-900 truncate">
                                {pdfFileName || 'Dokumen E-Book.pdf'}
                              </p>
                              <p className="text-[11px] text-emerald-700 font-semibold flex items-center gap-1">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>
                                  Siap dibaca di E-Reader
                                  {pdfFileSize ? ` • ${formatFileSize(pdfFileSize)}` : ''}
                                </span>
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => pdfInputRef.current?.click()}
                              className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg"
                            >
                              Ganti
                            </button>
                            <button
                              type="button"
                              onClick={handleRemovePdf}
                              className="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold rounded-lg"
                            >
                              Hapus
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => pdfInputRef.current?.click()}
                          className="w-full py-5 px-4 border-2 border-dashed border-blue-300 hover:border-blue-600 bg-white hover:bg-blue-50/40 rounded-xl flex flex-col items-center justify-center gap-2 transition-colors text-center"
                        >
                          <div className="w-10 h-10 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center">
                            <FileText className="w-5 h-5" />
                          </div>
                          <div>
                            <p className="font-bold text-gray-800">
                              Klik untuk Upload File PDF E-Book
                            </p>
                            <p className="text-[11px] text-gray-500 mt-0.5">
                              Pilih file .pdf langsung dari perangkat (untuk ukuran besar disarankan pakai Link Google Drive)
                            </p>
                          </div>
                        </button>
                      )}
                    </>
                  )}
                </div>
              ) : (
                <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200 text-amber-900 flex items-start gap-2.5">
                  <BookOpen className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">Mode Buku Cetak (Tersedia di Perpustakaan)</p>
                    <p className="text-[11px] opacity-90 mt-0.5">
                      Tidak perlu mengunggah file PDF. Gunakan fitur unggah foto di atas untuk memotret atau memilih sampul buku fisik.
                    </p>
                  </div>
                </div>
              )}

              <div>
                <label className="block font-bold text-gray-700 mb-1">Sinopsis & Ringkasan:</label>
                <textarea
                  rows={3}
                  value={synopsis}
                  onChange={(e) => setSynopsis(e.target.value)}
                  placeholder="Tuliskan ringkasan isi buku..."
                  className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:outline-hidden"
                />
              </div>

              <div className="flex gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="flex-1 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-xl"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || isUploadingCover || isUploadingPdf}
                  className="flex-1 py-2.5 bg-[#6546C7] hover:bg-purple-700 disabled:opacity-50 text-white font-bold rounded-xl shadow-xs flex items-center justify-center gap-2"
                >
                  {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{editingBook ? 'Simpan Perubahan' : 'Tambahkan Buku'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
