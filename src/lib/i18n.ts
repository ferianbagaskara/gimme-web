import type {
  BacklogStatus,
  Language,
  MyRating,
  PlayPriority,
} from '../types/game';

export interface I18nStrings {
  // Navigation tabs
  overview: string;
  library: string;
  insights: string;
  primaryNav: string;

  // Header controls
  saved: string;
  savedToDisk: string;
  localDraft: string;
  saving: string;
  unsaved: string;
  unsavedChanges: string;
  conflict: string;
  fileConflict: string;
  addGame: string;
  showPrices: string;
  hidePrices: string;
  settings: string;

  // File dropdown
  autoSavingDisk: string;
  localDraftMode: string;
  downloadBackup: string;
  aiSync: string;
  closeSwitchFile: string;

  // Settings popover
  appearance: string;
  light: string;
  dark: string;
  language: string;
  english: string;
  indonesia: string;
  currency: string;
  currencyNote: string;
  manageVocabularies: string;

  // Welcome screen
  welcomeTitle: string;
  welcomeSubtitle: string;
  openFile: string;
  createNewFile: string;
  importJsonCopy: string;
  loadExample: string;
  loadingLibrary: string;
  resumeSessionTitle: string;
  resumeSessionAction: string;
  discardLocalCopy: string;
  confirmDiscardLocalCopy: string;
  localFirstNote: string;
  fsaSupportedNote: string;
  fallbackStorageNote: string;
  invalidFileError: string;

  // Vocabulary manager modal
  vocabTitle: string;
  vocabSubtitle: string;
  stores: string;
  experiences: string;
  categories: string;
  addPlaceholder: string;
  add: string;
  rename: string;
  save: string;
  cancel: string;
  delete: string;
  emptyVocab: string;
  defaultStoreProtected: string;

  // Status / placeholder labels for main area
  gamesLoaded: string;
  totalSpent: string;
  needsAiFill: string;
  aiSyncPlaceholder: string;
  addGamePlaceholder: string;
  foundationReady: string;
  dismiss: string;

  // Overview
  playableLibrary: string;
  softwareExcluded: string;
  completionRate: string;
  completedOf: string;
  unplayedBacklog: string;
  unplayedGames: string;
  syncJson: string;
  currentlyPlaying: string;
  currentlyPlayingEmpty: string;
  viewAllInLibrary: string;
  upNextMustPlay: string;
  upNextEmpty: string;
  startPlaying: string;
  replayLater: string;
  replayLaterEmpty: string;

  // Library
  searchPlaceholder: string;
  allStatuses: string;
  allPriorities: string;
  allRatings: string;
  allExperiences: string;
  allCategories: string;
  allStores: string;
  unanalyzed: string;
  sortBy: string;
  sortUpdated: string;
  sortName: string;
  sortPriceDesc: string;
  sortPriceAsc: string;
  sortPriority: string;
  sortRating: string;
  clearFilters: string;
  showingCount: string;
  colGame: string;
  colStatus: string;
  colPriority: string;
  colRating: string;
  colExperience: string;
  colCategories: string;
  colStore: string;
  colPrice: string;
  noGamesMatch: string;
  noGamesYet: string;
  addFirstGame: string;
  unassigned: string;

  // GameFormModal
  addGameTitle: string;
  editGameTitle: string;
  gameName: string;
  gameNamePlaceholder: string;
  nameRequired: string;
  backlogStatus: string;
  myRating: string;
  boughtPrice: string;
  gameStore: string;
  optionalAiTags: string;
  optionalAiTagsHint: string;
  playPriority: string;
  gameplayExperience: string;
  noneBlank: string;
  selectCategories: string;
  softwareAutoSyncNote: string;
  addGameSubmit: string;
  saveChanges: string;
  deleteGame: string;
  confirmDelete: string;

  // Insights
  excludeSoftware: string;
  softwareHidden: string;
  averagePrice: string;
  paidAvg: string;
  freeGames: string;
  ofLibrary: string;
  backlogHealth: string;
  spendBreakdown: string;
  spendByStatus: string;
  spendByStore: string;
  tasteProfile: string;
  tasteProfileSubtitle: string;
  topExperiences: string;
  topCategories: string;
  tasteProfileEmpty: string;
  noInsightsData: string;
  gamesUnit: string;

  // AiSyncModal
  aiSyncTitle: string;
  step1Export: string;
  step2Import: string;
  gamesNeedFill: string;
  promptPreview: string;
  copyPromptOnly: string;
  downloadJson: string;
  copyPromptAndJson: string;
  copied: string;
  nextImportReview: string;
  pasteOrUploadLabel: string;
  pasteJsonPlaceholder: string;
  uploadJsonFile: string;
  analyzeJson: string;
  invalidJsonError: string;
  enriched: string;
  blocked: string;
  newTags: string;
  autoRejectedTitle: string;
  autoRejectedBanner: string;
  approveNewTagsTitle: string;
  approveNewTagsHint: string;
  approveAll: string;
  clearAll: string;
  proposedFillsTitle: string;
  noFillsFound: string;
  applyApprovedFills: string;
  backToStep1: string;
  tagPendingApproval: string;
  fieldLabel: string;
  originalLabel: string;
  attemptedLabel: string;

  // Reliability & Recovery
  storageBlockedTitle: string;
  storageBlockedDesc: string;
  recoveryTitle: string;
  recoveryCorruptedDesc: string;
  recoveryVersionDesc: string;
  recoverySchemaDesc: string;
  downloadRawData: string;
  copyRawData: string;
  discardDraft: string;
  confirmDiscardDraft: string;
  conflictTitle: string;
  conflictDesc: string;
  keepMineOverwrite: string;
  reloadFromDisk: string;
  downloadMyCopy: string;
  permissionLostTitle: string;
  permissionLostDesc: string;
  retrySave: string;
  reauthorizeSave: string;
  migrationNoticeTitle: string;
  assetUpdateBlockedTitle: string;
  assetUpdateBlockedDesc: string;
  reloadNow: string;
  safeCloseTitle: string;
  safeCloseUnsavedDesc: string;
  safeCloseLocalDraftDesc: string;
  safeCloseConflictDesc: string;
  keepCopyAndSwitch: string;
  discardAndContinue: string;
  discardAndClose: string;
  savedToDiskToast: string;
  backupDownloadedToast: string;
  aiSyncAppliedToast: string;
  sessionRetainedToast: string;
  aiSyncStaleWarning: string;
  aiSyncContractHint: string;
  aiSyncRevisionLabel: string;
  reloadLocalCopy: string;
  idbConflictTitle: string;
  errorBoundaryTitle: string;
  errorBoundaryDesc: string;
  tryAgain: string;
  technicalDetails: string;
  diskUnsavedBanner: string;
  interruptedSaveNotice: string;
}

export const TRANSLATIONS: Record<Language, I18nStrings> = {
  en: {
    overview: 'Overview',
    library: 'Library',
    insights: 'Insights',
    primaryNav: 'Primary navigation',

    saved: 'Saved',
    savedToDisk: 'Saved to disk',
    localDraft: 'Local draft',
    saving: 'Saving...',
    unsaved: 'Unsaved',
    unsavedChanges: 'Unsaved changes',
    conflict: 'Conflict',
    fileConflict: 'File conflict',
    addGame: 'Add Game',
    showPrices: 'Show prices',
    hidePrices: 'Hide prices',
    settings: 'Settings',

    autoSavingDisk: 'Auto-saving to disk',
    localDraftMode: 'Local browser draft',
    downloadBackup: 'Download backup JSON',
    aiSync: 'AI Sync (Prompt & Merge)',
    closeSwitchFile: 'Close / Switch file',

    appearance: 'Appearance',
    light: 'Light',
    dark: 'Dark',
    language: 'Language',
    english: 'English',
    indonesia: 'Indonesia',
    currency: 'Currency',
    currencyNote: 'Changes display symbol only — numbers stay as-is',
    manageVocabularies: 'Manage Vocabularies',

    welcomeTitle: 'Your local-first game library',
    welcomeSubtitle:
      'Open an existing gimerra-data.json file, start a fresh library, or explore with sample data. Everything stays on your device.',
    openFile: 'Open gimerra-data.json',
    createNewFile: 'Create new file',
    importJsonCopy: 'Import JSON copy',
    loadExample: 'Load example library',
    loadingLibrary: 'Loading your local library...',
    resumeSessionTitle: 'Saved working copy available',
    resumeSessionAction: 'Resume session',
    discardLocalCopy: 'Discard local copy',
    confirmDiscardLocalCopy: 'Confirm discard',
    localFirstNote: 'Zero backend, zero telemetry. Your JSON file is your database.',
    fsaSupportedNote: 'Direct disk auto-save is supported in this browser.',
    fallbackStorageNote:
      'Your browser will use localStorage drafts with JSON download and upload.',
    invalidFileError: 'Could not read that JSON file. Check that it matches the Gimerra v1 format.',

    vocabTitle: 'Vocabulary Manager',
    vocabSubtitle: 'Manage tags available for stores, experiences, and categories.',
    stores: 'Stores',
    experiences: 'Experiences',
    categories: 'Categories',
    addPlaceholder: 'Add new item...',
    add: 'Add',
    rename: 'Rename',
    save: 'Save',
    cancel: 'Cancel',
    delete: 'Delete',
    emptyVocab: 'No items yet.',
    defaultStoreProtected: 'Default store',

    gamesLoaded: 'Games Loaded',
    totalSpent: 'Total Spent',
    needsAiFill: 'Needs AI Fill',
    aiSyncPlaceholder: 'AI Sync modal will be wired in the next step.',
    addGamePlaceholder: 'Add Game modal will be wired in the next step.',
    foundationReady:
      'Local JSON persistence, state store, i18n, and header controls are active. View modules will plug into this shell.',
    dismiss: 'Dismiss',

    playableLibrary: 'Playable Library',
    softwareExcluded: 'software excluded',
    completionRate: 'Completion Rate',
    completedOf: 'completed of',
    unplayedBacklog: 'Unplayed Backlog',
    unplayedGames: 'unplayed games',
    syncJson: 'Sync JSON',
    currentlyPlaying: 'Currently Playing',
    currentlyPlayingEmpty: 'Nothing in progress right now. Pick a game from Up Next or your Library.',
    viewAllInLibrary: 'View all in Library',
    upNextMustPlay: 'Up Next — Must Play',
    upNextEmpty: 'No unplayed P1 Must Play games yet. Run AI Sync to prioritize your backlog.',
    startPlaying: 'Start Playing',
    replayLater: 'Replay Later',
    replayLaterEmpty: 'No games queued for replay yet.',

    searchPlaceholder: 'Search games, stores, tags...',
    allStatuses: 'All Statuses',
    allPriorities: 'All Priorities',
    allRatings: 'All Ratings',
    allExperiences: 'All Experiences',
    allCategories: 'All Categories',
    allStores: 'All Stores',
    unanalyzed: 'Unanalyzed',
    sortBy: 'Sort',
    sortUpdated: 'Updated (Newest)',
    sortName: 'Name (A–Z)',
    sortPriceDesc: 'Price (High–Low)',
    sortPriceAsc: 'Price (Low–High)',
    sortPriority: 'Priority (P1 → P5)',
    sortRating: 'Rating (S → D)',
    clearFilters: 'Clear filters',
    showingCount: 'Showing',
    colGame: 'Game',
    colStatus: 'Status',
    colPriority: 'Priority',
    colRating: 'Rating',
    colExperience: 'Experience',
    colCategories: 'Categories',
    colStore: 'Store',
    colPrice: 'Price',
    noGamesMatch: 'No games match your current filters.',
    noGamesYet: 'Your library is empty.',
    addFirstGame: 'Add your first game',
    unassigned: 'Unassigned',

    addGameTitle: 'Add Game',
    editGameTitle: 'Edit Game',
    gameName: 'Game Name',
    gameNamePlaceholder: 'e.g., Hollow Knight',
    nameRequired: 'Please enter a game name.',
    backlogStatus: 'Backlog Status',
    myRating: 'My Rating',
    boughtPrice: 'Bought Price',
    gameStore: 'Game Store',
    optionalAiTags: 'Optional AI Tags',
    optionalAiTagsHint: 'Leave blank to let BYO-LLM AI Sync fill these automatically.',
    playPriority: 'Play Priority',
    gameplayExperience: 'Gameplay Experience',
    noneBlank: 'None (Blank)',
    selectCategories: 'Categories',
    softwareAutoSyncNote:
      'Setting status to N/A — Software auto-sets rating & priority to N/A — Software and clears AI tags.',
    addGameSubmit: 'Add Game',
    saveChanges: 'Save Changes',
    deleteGame: 'Delete',
    confirmDelete: 'Confirm Delete',

    excludeSoftware: 'Exclude N/A — Software',
    softwareHidden: 'software hidden',
    averagePrice: 'Average Price',
    paidAvg: 'Paid avg',
    freeGames: 'Free Games',
    ofLibrary: 'of library',
    backlogHealth: 'Backlog Health',
    spendBreakdown: 'Spend Breakdown',
    spendByStatus: 'Spend by Status',
    spendByStore: 'Spend by Store',
    tasteProfile: 'Taste Profile',
    tasteProfileSubtitle: 'S & A rated games — top experiences and categories.',
    topExperiences: 'Top Experiences',
    topCategories: 'Top Categories',
    tasteProfileEmpty: 'Rate a few games S — Best or A — Great to unlock your taste profile.',
    noInsightsData: 'Add games to your library to see insights.',
    gamesUnit: 'games',

    aiSyncTitle: 'AI Sync (Prompt & Merge)',
    step1Export: '1. Export & Prompt',
    step2Import: '2. Import & Review',
    gamesNeedFill: 'games need AI fill',
    promptPreview: 'Strict Schema Prompt Preview',
    copyPromptOnly: 'Copy Prompt Only',
    downloadJson: 'Download JSON',
    copyPromptAndJson: 'Copy Prompt + JSON',
    copied: 'Copied',
    nextImportReview: 'Next: Import & Review',
    pasteOrUploadLabel: 'Paste LLM JSON output or upload a .json file',
    pasteJsonPlaceholder: 'Paste raw JSON or ```json ... ``` output from your LLM...',
    uploadJsonFile: 'Upload .json',
    analyzeJson: 'Analyze JSON',
    invalidJsonError: 'Could not parse incoming JSON. Make sure it contains a valid "games" array.',
    enriched: 'Enriched',
    blocked: 'Blocked',
    newTags: 'New Tags',
    autoRejectedTitle: 'Auto-Rejected',
    autoRejectedBanner:
      'Read-only field edits, deletions, or invented records were detected and automatically blocked.',
    approveNewTagsTitle: 'Approve New Vocabulary Tags',
    approveNewTagsHint: 'Unchecked tags will be skipped and not added to your vocabularies.',
    approveAll: 'Approve All',
    clearAll: 'Clear All',
    proposedFillsTitle: 'Proposed Blank-Only Fills',
    noFillsFound: 'No valid blank-to-filled updates were found in the imported JSON.',
    applyApprovedFills: 'Apply Approved Fills',
    backToStep1: 'Back',
    tagPendingApproval: 'Pending approval',
    fieldLabel: 'Field',
    originalLabel: 'Original',
    attemptedLabel: 'Attempted',

    storageBlockedTitle: 'Browser storage is blocked',
    storageBlockedDesc:
      'Gimerra cannot read or write localStorage in this session. You can still open a JSON file, work in memory, and download backups before closing.',
    recoveryTitle: 'Preserved recovery document',
    recoveryCorruptedDesc:
      'Your stored Gimerra draft contains invalid JSON syntax. It has been preserved intact so you can export or inspect it before discarding.',
    recoveryVersionDesc:
      'Your stored Gimerra draft uses an unsupported newer schema version. It has been preserved intact and was not overwritten.',
    recoverySchemaDesc:
      'Your stored Gimerra draft does not match the expected schema. It has been preserved intact for export or inspection.',
    downloadRawData: 'Download raw JSON',
    copyRawData: 'Copy raw JSON',
    discardDraft: 'Discard preserved draft',
    confirmDiscardDraft: 'Confirm discard',
    conflictTitle: 'External file conflict detected',
    conflictDesc:
      'The JSON file on disk changed outside Gimerra. Your local edits are safe in memory/draft. Choose whether to reload from disk or overwrite it.',
    keepMineOverwrite: 'Overwrite with my copy',
    reloadFromDisk: 'Reload from disk',
    downloadMyCopy: 'Download my copy',
    permissionLostTitle: 'Disk write permission required',
    permissionLostDesc:
      'Browser permission to write to your JSON file is no longer granted. Your changes remain in your local draft.',
    retrySave: 'Retry save to disk',
    reauthorizeSave: 'Re-authorize & save',
    migrationNoticeTitle: 'Library migrated safely',
    assetUpdateBlockedTitle: 'Updated app version available',
    assetUpdateBlockedDesc:
      'A deployment asset failed to load. Automatic reload was paused to protect your unrecovered changes. Download a backup first, then reload.',
    reloadNow: 'Reload page',
    safeCloseTitle: 'Save before switching?',
    safeCloseUnsavedDesc:
      'You have changes that have not finished saving to disk. Download a backup or retry saving before continuing.',
    safeCloseLocalDraftDesc:
      'Your current library is stored only as a local browser working copy (not yet saved to a disk file). Keep it locally to resume later, or download a backup first.',
    safeCloseConflictDesc:
      'This file has an unresolved external conflict. Download your copy before closing or switching so you do not lose edits.',
    keepCopyAndSwitch: 'Keep copy & switch',
    discardAndContinue: 'Discard & continue',
    discardAndClose: 'Discard copy & close',
    savedToDiskToast: 'Saved to disk.',
    backupDownloadedToast: 'Backup JSON downloaded.',
    aiSyncAppliedToast: 'Approved AI Sync fills applied.',
    sessionRetainedToast: 'Working copy kept locally for safe resume.',
    aiSyncStaleWarning:
      'Your library changed since Step 1 was prepared. Reset Step 1 to generate a fresh export identity.',
    aiSyncContractHint: 'Export identity',
    aiSyncRevisionLabel: 'Rev',
    reloadLocalCopy: 'Reload local copy',
    idbConflictTitle: 'Working copy changed in another tab',
    errorBoundaryTitle: 'Something went wrong in Gimerra',
    errorBoundaryDesc:
      'An unexpected error interrupted rendering. Your local draft and disk JSON file were not deleted.',
    tryAgain: 'Try again',
    technicalDetails: 'Technical details',
    diskUnsavedBanner: 'Changes could not be saved to disk yet.',
    interruptedSaveNotice:
      'Recovered your local draft from an interrupted save. Re-open your disk file or download a backup to keep it in sync.',
  },
  id: {
    overview: 'Ringkasan',
    library: 'Pustaka',
    insights: 'Wawasan',
    primaryNav: 'Navigasi utama',

    saved: 'Tersimpan',
    savedToDisk: 'Tersimpan di disk',
    localDraft: 'Draf lokal',
    saving: 'Menyimpan...',
    unsaved: 'Belum simpan',
    unsavedChanges: 'Perubahan belum disimpan',
    conflict: 'Konflik',
    fileConflict: 'Konflik file',
    addGame: 'Tambah',
    showPrices: 'Tampilkan harga',
    hidePrices: 'Sembunyikan harga',
    settings: 'Pengaturan',

    autoSavingDisk: 'Simpan otomatis ke disk',
    localDraftMode: 'Draf lokal browser',
    downloadBackup: 'Unduh cadangan JSON',
    aiSync: 'Sinkron AI (Prompt & Merge)',
    closeSwitchFile: 'Tutup / Ganti file',

    appearance: 'Tampilan',
    light: 'Terang',
    dark: 'Gelap',
    language: 'Bahasa',
    english: 'English',
    indonesia: 'Indonesia',
    currency: 'Mata Uang',
    currencyNote: 'Hanya mengubah simbol tampilan — angka tetap sama',
    manageVocabularies: 'Kelola Kosakata',

    welcomeTitle: 'Pustaka game lokal Anda',
    welcomeSubtitle:
      'Buka file gimerra-data.json yang ada, buat pustaka baru, atau coba data contoh. Semua data tetap tersimpan di perangkat Anda.',
    openFile: 'Buka gimerra-data.json',
    createNewFile: 'Buat file baru',
    importJsonCopy: 'Impor salinan JSON',
    loadExample: 'Muat pustaka contoh',
    loadingLibrary: 'Memuat pustaka lokal Anda...',
    resumeSessionTitle: 'Salinan kerja tersimpan tersedia',
    resumeSessionAction: 'Lanjutkan sesi',
    discardLocalCopy: 'Buang salinan lokal',
    confirmDiscardLocalCopy: 'Konfirmasi buang',
    localFirstNote: 'Tanpa server, tanpa telemetri. File JSON adalah database Anda.',
    fsaSupportedNote: 'Simpan otomatis langsung ke disk didukung di browser ini.',
    fallbackStorageNote:
      'Browser ini memakai draf localStorage dengan unduh dan unggah JSON.',
    invalidFileError: 'Gagal membaca file JSON. Pastikan formatnya sesuai Gimerra v1.',

    vocabTitle: 'Kelola Kosakata',
    vocabSubtitle: 'Atur label untuk toko, pengalaman bermain, dan kategori.',
    stores: 'Toko',
    experiences: 'Pengalaman',
    categories: 'Kategori',
    addPlaceholder: 'Tambah item baru...',
    add: 'Tambah',
    rename: 'Ubah nama',
    save: 'Simpan',
    cancel: 'Batal',
    delete: 'Hapus',
    emptyVocab: 'Belum ada item.',
    defaultStoreProtected: 'Toko bawaan',

    gamesLoaded: 'Total Game',
    totalSpent: 'Total Belanja',
    needsAiFill: 'Perlu Isi AI',
    aiSyncPlaceholder: 'Modal Sinkron AI akan dihubungkan pada tahap berikutnya.',
    addGamePlaceholder: 'Modal Tambah Game akan dihubungkan pada tahap berikutnya.',
    foundationReady:
      'Persistensi JSON lokal, state store, i18n, dan kontrol header sudah aktif. Modul tampilan akan masuk ke kerangka ini.',
    dismiss: 'Tutup',

    playableLibrary: 'Pustaka Game',
    softwareExcluded: 'software dikecualikan',
    completionRate: 'Tingkat Tamat',
    completedOf: 'tamat dari',
    unplayedBacklog: 'Backlog Belum Main',
    unplayedGames: 'game belum main',
    syncJson: 'Sinkron JSON',
    currentlyPlaying: 'Sedang Dimainkan',
    currentlyPlayingEmpty: 'Belum ada game yang sedang dimainkan. Pilih dari Wajib Main atau Pustaka.',
    viewAllInLibrary: 'Lihat semua di Pustaka',
    upNextMustPlay: 'Selanjutnya — Wajib Main',
    upNextEmpty: 'Belum ada game P1 Wajib Main yang belum dimainkan. Jalankan Sinkron AI untuk memprioritaskan.',
    startPlaying: 'Mulai Main',
    replayLater: 'Main Lagi',
    replayLaterEmpty: 'Belum ada game dalam daftar main ulang.',

    searchPlaceholder: 'Cari game, toko, tag...',
    allStatuses: 'Semua Status',
    allPriorities: 'Semua Prioritas',
    allRatings: 'Semua Rating',
    allExperiences: 'Semua Pengalaman',
    allCategories: 'Semua Kategori',
    allStores: 'Semua Toko',
    unanalyzed: 'Belum Dianalisis',
    sortBy: 'Urutkan',
    sortUpdated: 'Diperbarui (Terbaru)',
    sortName: 'Nama (A–Z)',
    sortPriceDesc: 'Harga (Tertinggi)',
    sortPriceAsc: 'Harga (Terendah)',
    sortPriority: 'Prioritas (P1 → P5)',
    sortRating: 'Rating (S → D)',
    clearFilters: 'Hapus filter',
    showingCount: 'Menampilkan',
    colGame: 'Game',
    colStatus: 'Status',
    colPriority: 'Prioritas',
    colRating: 'Rating',
    colExperience: 'Pengalaman',
    colCategories: 'Kategori',
    colStore: 'Toko',
    colPrice: 'Harga',
    noGamesMatch: 'Tidak ada game yang cocok dengan filter saat ini.',
    noGamesYet: 'Pustaka Anda masih kosong.',
    addFirstGame: 'Tambah game pertama Anda',
    unassigned: 'Belum Diatur',

    addGameTitle: 'Tambah Game',
    editGameTitle: 'Edit Game',
    gameName: 'Nama Game',
    gameNamePlaceholder: 'mis., Hollow Knight',
    nameRequired: 'Masukkan nama game.',
    backlogStatus: 'Status Backlog',
    myRating: 'Rating Saya',
    boughtPrice: 'Harga Beli',
    gameStore: 'Toko Game',
    optionalAiTags: 'Tag AI Opsional',
    optionalAiTagsHint: 'Biarkan kosong agar Sinkron AI BYO-LLM mengisinya otomatis.',
    playPriority: 'Prioritas Main',
    gameplayExperience: 'Pengalaman Bermain',
    noneBlank: 'Kosong',
    selectCategories: 'Kategori',
    softwareAutoSyncNote:
      'Status N/A — Software otomatis mengatur rating & prioritas ke N/A — Software serta menghapus tag AI.',
    addGameSubmit: 'Tambah Game',
    saveChanges: 'Simpan Perubahan',
    deleteGame: 'Hapus',
    confirmDelete: 'Konfirmasi Hapus',

    excludeSoftware: 'Kecualikan N/A — Software',
    softwareHidden: 'software disembunyikan',
    averagePrice: 'Harga Rata-rata',
    paidAvg: 'Rata-rata berbayar',
    freeGames: 'Game Gratis',
    ofLibrary: 'dari pustaka',
    backlogHealth: 'Kesehatan Backlog',
    spendBreakdown: 'Rincian Belanja',
    spendByStatus: 'Belanja per Status',
    spendByStore: 'Belanja per Toko',
    tasteProfile: 'Profil Selera',
    tasteProfileSubtitle: 'Game rating S & A — pengalaman dan kategori teratas.',
    topExperiences: 'Pengalaman Teratas',
    topCategories: 'Kategori Teratas',
    tasteProfileEmpty: 'Beri rating S — Terbaik atau A — Hebat pada beberapa game untuk melihat profil selera.',
    noInsightsData: 'Tambahkan game ke pustaka untuk melihat wawasan.',
    gamesUnit: 'game',

    aiSyncTitle: 'Sinkron AI (Prompt & Merge)',
    step1Export: '1. Ekspor & Prompt',
    step2Import: '2. Impor & Tinjau',
    gamesNeedFill: 'game perlu diisi AI',
    promptPreview: 'Pratinjau Prompt Skema Ketat',
    copyPromptOnly: 'Salin Prompt Saja',
    downloadJson: 'Unduh JSON',
    copyPromptAndJson: 'Salin Prompt + JSON',
    copied: 'Tersalin',
    nextImportReview: 'Lanjut: Impor & Tinjau',
    pasteOrUploadLabel: 'Tempel output JSON LLM atau unggah file .json',
    pasteJsonPlaceholder: 'Tempel JSON mentah atau blok ```json ... ``` dari LLM Anda...',
    uploadJsonFile: 'Unggah .json',
    analyzeJson: 'Analisis JSON',
    invalidJsonError: 'Gagal membaca JSON. Pastikan berisi array "games" yang valid.',
    enriched: 'Diperkaya',
    blocked: 'Diblokir',
    newTags: 'Tag Baru',
    autoRejectedTitle: 'Ditolak Otomatis',
    autoRejectedBanner:
      'Perubahan kolom baca-saja, penghapusan, atau entri baru terdeteksi dan otomatis diblokir.',
    approveNewTagsTitle: 'Setujui Tag Kosakata Baru',
    approveNewTagsHint: 'Tag yang tidak dicentang akan dilewati dan tidak ditambahkan ke kosakata.',
    approveAll: 'Setujui Semua',
    clearAll: 'Hapus Pilihan',
    proposedFillsTitle: 'Usulan Pengisian Kosong',
    noFillsFound: 'Tidak ditemukan pembaruan kosong-ke-terisi yang valid pada JSON impor.',
    applyApprovedFills: 'Terapkan Isian Disetujui',
    backToStep1: 'Kembali',
    tagPendingApproval: 'Menunggu persetujuan',
    fieldLabel: 'Kolom',
    originalLabel: 'Asli',
    attemptedLabel: 'Percobaan',

    storageBlockedTitle: 'Penyimpanan browser diblokir',
    storageBlockedDesc:
      'Gimerra tidak dapat membaca atau menulis localStorage di sesi ini. Anda tetap bisa membuka file JSON, mengedit di memori, dan mengunduh cadangan sebelum menutup.',
    recoveryTitle: 'Dokumen pemulihan disimpan',
    recoveryCorruptedDesc:
      'Draf Gimerra tersimpan memiliki sintaks JSON tidak valid. Data asli disimpan utuh agar bisa Anda ekspor atau periksa sebelum dibuang.',
    recoveryVersionDesc:
      'Draf Gimerra tersimpan memakai versi skema lebih baru yang belum didukung. Data asli disimpan utuh dan tidak ditimpa.',
    recoverySchemaDesc:
      'Draf Gimerra tersimpan tidak sesuai skema yang diharapkan. Data asli disimpan utuh untuk diekspor atau diperiksa.',
    downloadRawData: 'Unduh JSON mentah',
    copyRawData: 'Salin JSON mentah',
    discardDraft: 'Buang draf tersimpan',
    confirmDiscardDraft: 'Konfirmasi buang',
    conflictTitle: 'Konflik file eksternal terdeteksi',
    conflictDesc:
      'File JSON di disk berubah di luar Gimerra. Perubahan lokal Anda tetap aman. Pilih muat ulang dari disk atau timpa dengan versi Anda.',
    keepMineOverwrite: 'Timpa dengan versi saya',
    reloadFromDisk: 'Muat ulang dari disk',
    downloadMyCopy: 'Unduh versi saya',
    permissionLostTitle: 'Izin tulis disk diperlukan',
    permissionLostDesc:
      'Izin browser untuk menulis ke file JSON Anda tidak lagi aktif. Perubahan Anda tetap aman di draf lokal.',
    retrySave: 'Coba simpan lagi',
    reauthorizeSave: 'Beri izin & simpan',
    migrationNoticeTitle: 'Pustaka dimigrasi dengan aman',
    assetUpdateBlockedTitle: 'Versi aplikasi baru tersedia',
    assetUpdateBlockedDesc:
      'File aset gagal dimuat. Muat ulang otomatis ditunda demi melindungi perubahan yang belum tersimpan. Unduh cadangan terlebih dahulu, lalu muat ulang.',
    reloadNow: 'Muat ulang halaman',
    safeCloseTitle: 'Simpan sebelum berpindah?',
    safeCloseUnsavedDesc:
      'Ada perubahan yang belum selesai disimpan ke disk. Unduh cadangan atau coba simpan lagi sebelum melanjutkan.',
    safeCloseLocalDraftDesc:
      'Pustaka ini hanya tersimpan sebagai salinan kerja lokal browser (belum disimpan ke file disk). Simpan lokal agar bisa dilanjutkan, atau unduh cadangan terlebih dahulu.',
    safeCloseConflictDesc:
      'File ini memiliki konflik eksternal yang belum diselesaikan. Unduh versi Anda sebelum menutup atau berpindah.',
    keepCopyAndSwitch: 'Simpan salinan & ganti',
    discardAndContinue: 'Buang & lanjutkan',
    discardAndClose: 'Buang salinan & tutup',
    savedToDiskToast: 'Tersimpan di disk.',
    backupDownloadedToast: 'Cadangan JSON diunduh.',
    aiSyncAppliedToast: 'Isian Sinkron AI yang disetujui diterapkan.',
    sessionRetainedToast: 'Salinan kerja disimpan lokal agar aman dilanjutkan.',
    aiSyncStaleWarning:
      'Pustaka berubah sejak Langkah 1 disiapkan. Muat ulang Langkah 1 untuk identitas ekspor terbaru.',
    aiSyncContractHint: 'Identitas ekspor',
    aiSyncRevisionLabel: 'Rev',
    reloadLocalCopy: 'Muat ulang salinan lokal',
    idbConflictTitle: 'Salinan kerja berubah di tab lain',
    errorBoundaryTitle: 'Terjadi masalah di Gimerra',
    errorBoundaryDesc:
      'Kesalahan tak terduga menghentikan tampilan. Draf lokal dan file JSON disk Anda tidak dihapus.',
    tryAgain: 'Coba lagi',
    technicalDetails: 'Detail teknis',
    diskUnsavedBanner: 'Perubahan belum berhasil disimpan ke disk.',
    interruptedSaveNotice:
      'Draf lokal dipulihkan dari sesi penyimpanan yang terputus. Buka kembali file disk atau unduh cadangan agar tetap sinkron.',
  },
};

const BACKLOG_STATUS_LABELS: Record<Language, Record<BacklogStatus, string>> = {
  en: {
    'Not Started': 'Not Started',
    Playing: 'Playing',
    'On Hold': 'On Hold',
    Completed: 'Completed',
    Abandoned: 'Abandoned',
    'Replay Later': 'Replay Later',
    'N/A — Software': 'N/A — Software',
  },
  id: {
    'Not Started': 'Belum Main',
    Playing: 'Sedang Main',
    'On Hold': 'Ditunda',
    Completed: 'Tamat',
    Abandoned: 'Ditinggalkan',
    'Replay Later': 'Main Lagi',
    'N/A — Software': 'N/A — Software',
  },
};

const MY_RATING_LABELS: Record<Language, Record<MyRating, string>> = {
  en: {
    'S — Best': 'S — Best',
    'A — Great': 'A — Great',
    'B — Good': 'B — Good',
    'C — Bad': 'C — Bad',
    'D — Trash': 'D — Trash',
    'N/A — Software': 'N/A — Software',
    'N/A — Not Started': 'N/A — Not Started',
  },
  id: {
    'S — Best': 'S — Terbaik',
    'A — Great': 'A — Hebat',
    'B — Good': 'B — Bagus',
    'C — Bad': 'C — Kurang',
    'D — Trash': 'D — Buruk',
    'N/A — Software': 'N/A — Software',
    'N/A — Not Started': 'N/A — Belum Main',
  },
};

const PLAY_PRIORITY_LABELS: Record<Language, Record<PlayPriority, string>> = {
  en: {
    '': 'Unassigned',
    'P1 — Must Play': 'P1 — Must Play',
    'P2 — High': 'P2 — High',
    'P3 — Medium': 'P3 — Medium',
    'P4 — Low': 'P4 — Low',
    'P5 — Optional': 'P5 — Optional',
    'N/A — Software': 'N/A — Software',
  },
  id: {
    '': 'Belum Diatur',
    'P1 — Must Play': 'P1 — Wajib Main',
    'P2 — High': 'P2 — Tinggi',
    'P3 — Medium': 'P3 — Sedang',
    'P4 — Low': 'P4 — Rendah',
    'P5 — Optional': 'P5 — Opsional',
    'N/A — Software': 'N/A — Software',
  },
};

export function getStrings(lang: Language): I18nStrings {
  return TRANSLATIONS[lang];
}

export function getBacklogStatusLabel(status: BacklogStatus, lang: Language): string {
  return BACKLOG_STATUS_LABELS[lang][status];
}

export function getMyRatingLabel(rating: MyRating, lang: Language): string {
  return MY_RATING_LABELS[lang][rating];
}

export function getPlayPriorityLabel(priority: PlayPriority, lang: Language): string {
  return PLAY_PRIORITY_LABELS[lang][priority];
}
