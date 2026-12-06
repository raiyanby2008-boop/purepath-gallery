(function () {
  "use strict";

  const themeToggleBtn = document.getElementById("themeToggleBtn");
  const openLoginBtn = document.getElementById("openLoginBtn");
  const adminControls = document.getElementById("adminControls");
  const logoutBtn = document.getElementById("logoutBtn");
  const configAlert = document.getElementById("configAlert");

  const uploadSection = document.getElementById("uploadSection");
  const dropZone = document.getElementById("dropZone");
  const fileInput = document.getElementById("fileInput");
  const selectedQueue = document.getElementById("selectedQueue");
  const queueCount = document.getElementById("queueCount");
  const queueList = document.getElementById("queueList");
  const clearQueueBtn = document.getElementById("clearQueueBtn");
  const startUploadBtn = document.getElementById("startUploadBtn");
  const uploadProgressBox = document.getElementById("uploadProgressBox");
  const uploadStatusText = document.getElementById("uploadStatusText");
  const uploadPercentText = document.getElementById("uploadPercentText");
  const uploadProgressBar = document.getElementById("uploadProgressBar");

  const searchInput = document.getElementById("searchInput");
  const dateFilterInput = document.getElementById("dateFilterInput");
  const clearFiltersBtn = document.getElementById("clearFiltersBtn");
  const refreshBtn = document.getElementById("refreshBtn");
  const refreshIcon = document.getElementById("refreshIcon");
  const imageCountLabel = document.getElementById("imageCountLabel");
  const galleryGrid = document.getElementById("galleryGrid");
  const emptyState = document.getElementById("emptyState");
  const emptyStateMsg = document.getElementById("emptyStateMsg");

  const loginModal = document.getElementById("loginModal");
  const closeLoginModal = document.getElementById("closeLoginModal");
  const loginForm = document.getElementById("loginForm");
  const adminEmailInput = document.getElementById("adminEmail");
  const adminPasswordInput = document.getElementById("adminPassword");
  const loginErrorMsg = document.getElementById("loginErrorMsg");
  const loginSubmitBtn = document.getElementById("loginSubmitBtn");

  const lightboxModal = document.getElementById("lightboxModal");
  const closeLightboxBtn = document.getElementById("closeLightboxBtn");
  const lightboxImg = document.getElementById("lightboxImg");
  const lightboxTitle = document.getElementById("lightboxTitle");
  const lightboxDate = document.getElementById("lightboxDate");
  const lbCopyLinkBtn = document.getElementById("lbCopyLinkBtn");
  const lbCopyMdBtn = document.getElementById("lbCopyMdBtn");
  const lbOpenOriginalBtn = document.getElementById("lbOpenOriginalBtn");

  const deleteModal = document.getElementById("deleteModal");
  const closeDeleteModal = document.getElementById("closeDeleteModal");
  const cancelDeleteBtn = document.getElementById("cancelDeleteBtn");
  const confirmDeleteBtn = document.getElementById("confirmDeleteBtn");
  const deleteTargetName = document.getElementById("deleteTargetName");

  const toastContainer = document.getElementById("toastContainer");

  const DEFAULT_ALLOWED_MIME_TYPES = [
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp"
  ];
  const DEFAULT_MAX_FILE_SIZE_MB = 10;

  let appConfig = null;
  let supabaseClient = null;
  let currentUser = null;
  let allImages = [];
  let pendingFiles = [];
  let activeLightboxImage = null;
  let imagePendingDelete = null;

  function resolveConfig() {
    const raw =
      typeof SUPABASE_CONFIG !== "undefined" && SUPABASE_CONFIG
        ? SUPABASE_CONFIG
        : window.SUPABASE_CONFIG;

    if (!raw || typeof raw !== "object") {
      return null;
    }

    const url = typeof raw.URL === "string" ? raw.URL.trim() : "";
    const anonKey = typeof raw.ANON_KEY === "string" ? raw.ANON_KEY.trim() : "";

    return {
      URL: url,
      ANON_KEY: anonKey,
      BUCKET_NAME:
        typeof raw.BUCKET_NAME === "string" && raw.BUCKET_NAME.trim()
          ? raw.BUCKET_NAME.trim()
          : "purepath-images",
      TABLE_NAME:
        typeof raw.TABLE_NAME === "string" && raw.TABLE_NAME.trim()
          ? raw.TABLE_NAME.trim()
          : "gallery_images",
      MAX_FILE_SIZE_MB:
        typeof raw.MAX_FILE_SIZE_MB === "number" && raw.MAX_FILE_SIZE_MB > 0
          ? raw.MAX_FILE_SIZE_MB
          : DEFAULT_MAX_FILE_SIZE_MB,
      ALLOWED_MIME_TYPES:
        Array.isArray(raw.ALLOWED_MIME_TYPES) && raw.ALLOWED_MIME_TYPES.length > 0
          ? raw.ALLOWED_MIME_TYPES
          : DEFAULT_ALLOWED_MIME_TYPES
    };
  }

  function isConfigValid(cfg) {
    if (!cfg || !cfg.URL || !cfg.ANON_KEY) {
      return false;
    }
    const invalidUrls = ["YOUR_SUPABASE_URL", ""];
    const invalidKeys = [
      "YOUR_SUPABASE_ANON_KEY",
      "YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY",
      ""
    ];
    return !invalidUrls.includes(cfg.URL) && !invalidKeys.includes(cfg.ANON_KEY);
  }

  function initTheme() {
    const savedTheme = localStorage.getItem("purepath_theme");
    const prefersDark =
      window.matchMedia &&
      window.matchMedia("(prefers-color-scheme: dark)").matches;
    const theme = savedTheme || (prefersDark ? "dark" : "light");
    document.documentElement.setAttribute("data-theme", theme);
  }

  themeToggleBtn.addEventListener("click", () => {
    const current = document.documentElement.getAttribute("data-theme");
    const next = current === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem("purepath_theme", next);
  });

  function showToast(message, type = "info") {
    const toast = document.createElement("div");
    toast.className = `toast ${type === "error" ? "toast-error" : type === "success" ? "toast-success" : ""}`;
    toast.textContent = message;
    toastContainer.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transform = "translateY(10px)";
      toast.style.transition = "all 0.2s ease";
      setTimeout(() => toast.remove(), 220);
    }, 3000);
  }

  async function copyToClipboard(text, successMessage) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const textArea = document.createElement("textarea");
        textArea.value = text;
        textArea.style.position = "fixed";
        textArea.style.left = "-9999px";
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        document.execCommand("copy");
        textArea.remove();
      }
      showToast(successMessage, "success");
    } catch (_err) {
      showToast("Copy failed. Please use 'Open Image' and copy URL.", "error");
    }
  }

  async function initSupabase() {
    appConfig = resolveConfig();

    if (!isConfigValid(appConfig)) {
      configAlert.classList.remove("hidden");
      imageCountLabel.textContent = "Waiting for Supabase configuration...";
      return false;
    }

    if (!window.supabase || typeof window.supabase.createClient !== "function") {
      configAlert.classList.remove("hidden");
      configAlert.innerHTML =
        "<strong>SDK Error:</strong> Supabase JavaScript client failed to load. Check your connection and reload.";
      imageCountLabel.textContent = "Supabase client unavailable.";
      return false;
    }

    configAlert.classList.add("hidden");
    supabaseClient = window.supabase.createClient(
      appConfig.URL,
      appConfig.ANON_KEY
    );

    const { data: sessionData } = await supabaseClient.auth.getSession();
    currentUser = sessionData && sessionData.session ? sessionData.session.user : null;
    updateAuthUI();

    supabaseClient.auth.onAuthStateChange((_event, session) => {
      currentUser = session ? session.user : null;
      updateAuthUI();
      renderGallery();
    });

    return true;
  }

  function updateAuthUI() {
    if (currentUser) {
      openLoginBtn.classList.add("hidden");
      adminControls.classList.remove("hidden");
      uploadSection.classList.remove("hidden");
    } else {
      openLoginBtn.classList.remove("hidden");
      adminControls.classList.add("hidden");
      uploadSection.classList.add("hidden");
      clearPendingFiles();
    }
  }

  openLoginBtn.addEventListener("click", () => {
    loginErrorMsg.classList.add("hidden");
    loginForm.reset();
    loginModal.classList.remove("hidden");
    setTimeout(() => adminEmailInput.focus(), 100);
  });

  closeLoginModal.addEventListener("click", () => {
    loginModal.classList.add("hidden");
  });

  loginModal.addEventListener("click", (e) => {
    if (e.target === loginModal) loginModal.classList.add("hidden");
  });

  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!supabaseClient) return;

    const email = adminEmailInput.value.trim();
    const password = adminPasswordInput.value;

    loginSubmitBtn.disabled = true;
    loginSubmitBtn.textContent = "Signing in...";
    loginErrorMsg.classList.add("hidden");

    const { data, error } = await supabaseClient.auth.signInWithPassword({
      email,
      password
    });

    loginSubmitBtn.disabled = false;
    loginSubmitBtn.textContent = "Sign In";

    if (error) {
      loginErrorMsg.textContent = error.message || "Invalid email or password.";
      loginErrorMsg.classList.remove("hidden");
      return;
    }

    currentUser = data.user;
    loginModal.classList.add("hidden");
    updateAuthUI();
    renderGallery();
    showToast("Admin login successful!", "success");
  });

  logoutBtn.addEventListener("click", async () => {
    if (!supabaseClient) return;
    await supabaseClient.auth.signOut();
    currentUser = null;
    updateAuthUI();
    renderGallery();
    showToast("Logged out successfully.");
  });

  dropZone.addEventListener("click", () => fileInput.click());

  dropZone.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      fileInput.click();
    }
  });

  dropZone.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropZone.classList.add("drag-over");
  });

  dropZone.addEventListener("dragleave", () => {
    dropZone.classList.remove("drag-over");
  });

  dropZone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropZone.classList.remove("drag-over");
    if (e.dataTransfer && e.dataTransfer.files) {
      handleFileSelection(e.dataTransfer.files);
    }
  });

  fileInput.addEventListener("change", (e) => {
    if (e.target.files) {
      handleFileSelection(e.target.files);
    }
  });

  function handleFileSelection(fileList) {
    const maxMb = appConfig ? appConfig.MAX_FILE_SIZE_MB : DEFAULT_MAX_FILE_SIZE_MB;
    const allowedTypes = appConfig
      ? appConfig.ALLOWED_MIME_TYPES
      : DEFAULT_ALLOWED_MIME_TYPES;
    const maxBytes = maxMb * 1024 * 1024;
    const validFiles = [];

    Array.from(fileList).forEach((file) => {
      if (!allowedTypes.includes(file.type)) {
        showToast(`Skipped "${file.name}": Only JPG, PNG & WebP allowed.`, "error");
        return;
      }
      if (file.size > maxBytes) {
        showToast(`Skipped "${file.name}": Exceeds ${maxMb}MB limit.`, "error");
        return;
      }
      validFiles.push(file);
    });

    if (validFiles.length > 0) {
      pendingFiles = [...pendingFiles, ...validFiles];
      renderQueue();
    }
    fileInput.value = "";
  }

  function renderQueue() {
    if (pendingFiles.length === 0) {
      selectedQueue.classList.add("hidden");
      return;
    }

    selectedQueue.classList.remove("hidden");
    queueCount.textContent = `${pendingFiles.length} file${pendingFiles.length > 1 ? "s" : ""} ready`;
    queueList.innerHTML = "";

    pendingFiles.forEach((file) => {
      const li = document.createElement("li");
      li.className = "queue-item";

      const nameSpan = document.createElement("span");
      nameSpan.className = "queue-item-name";
      nameSpan.textContent = file.name;

      const sizeSpan = document.createElement("span");
      sizeSpan.className = "queue-item-size";
      sizeSpan.textContent = formatBytes(file.size);

      li.appendChild(nameSpan);
      li.appendChild(sizeSpan);
      queueList.appendChild(li);
    });
  }

  function clearPendingFiles() {
    pendingFiles = [];
    queueList.innerHTML = "";
    selectedQueue.classList.add("hidden");
  }

  clearQueueBtn.addEventListener("click", clearPendingFiles);

  function generateUniqueStoragePath(userId, originalName) {
    const ext =
      originalName.split(".").pop().toLowerCase().replace(/[^a-z0-9]/g, "") ||
      "png";
    const cleanBase = originalName
      .replace(/\.[^/.]+$/, "")
      .replace(/[^a-zA-Z0-9_-]/g, "_")
      .substring(0, 40);
    const timestamp = Date.now();
    const randomStr = Math.random().toString(36).substring(2, 8);
    return `${userId}/${timestamp}_${randomStr}_${cleanBase}.${ext}`;
  }

  startUploadBtn.addEventListener("click", async () => {
    if (!supabaseClient || !currentUser || !appConfig) {
      showToast("Please login as Admin first.", "error");
      return;
    }
    if (pendingFiles.length === 0) return;

    startUploadBtn.disabled = true;
    clearQueueBtn.disabled = true;
    uploadProgressBox.classList.remove("hidden");

    const total = pendingFiles.length;
    let successCount = 0;

    for (let i = 0; i < total; i++) {
      const file = pendingFiles[i];
      const percentBefore = Math.round((i / total) * 100);
      updateProgress(percentBefore, `Uploading ${i + 1} of ${total}: ${file.name}`);

      const storagePath = generateUniqueStoragePath(currentUser.id, file.name);

      const { error: storageError } = await supabaseClient.storage
        .from(appConfig.BUCKET_NAME)
        .upload(storagePath, file, {
          contentType: file.type,
          cacheControl: "31536000",
          upsert: false
        });

      if (storageError) {
        showToast(`Failed to upload ${file.name}: ${storageError.message}`, "error");
        continue;
      }

      const { data: urlData } = supabaseClient.storage
        .from(appConfig.BUCKET_NAME)
        .getPublicUrl(storagePath);

      const publicUrl = urlData.publicUrl;

      const { error: dbError } = await supabaseClient
        .from(appConfig.TABLE_NAME)
        .insert([
          {
            file_name: file.name,
            storage_path: storagePath,
            public_url: publicUrl,
            file_size: file.size,
            mime_type: file.type,
            user_id: currentUser.id
          }
        ]);

      if (dbError) {
        await supabaseClient.storage
          .from(appConfig.BUCKET_NAME)
          .remove([storagePath]);
        showToast(`Database error for ${file.name}: ${dbError.message}`, "error");
        continue;
      }

      successCount++;
      const percentAfter = Math.round(((i + 1) / total) * 100);
      updateProgress(percentAfter, `Uploaded ${i + 1} of ${total}`);
    }

    startUploadBtn.disabled = false;
    clearQueueBtn.disabled = false;
    clearPendingFiles();

    setTimeout(() => {
      uploadProgressBox.classList.add("hidden");
      updateProgress(0, "");
    }, 1200);

    if (successCount > 0) {
      showToast(
        `${successCount} image${successCount > 1 ? "s" : ""} uploaded successfully!`,
        "success"
      );
      await fetchImages();
    }
  });

  function updateProgress(percent, text) {
    uploadProgressBar.style.width = `${percent}%`;
    uploadPercentText.textContent = `${percent}%`;
    uploadStatusText.textContent = text;
  }

  async function fetchImages() {
    if (!supabaseClient || !appConfig) return;

    refreshIcon.classList.add("spin");
    imageCountLabel.textContent = "Loading gallery...";

    const { data, error } = await supabaseClient
      .from(appConfig.TABLE_NAME)
      .select("*")
      .order("created_at", { ascending: false });

    refreshIcon.classList.remove("spin");

    if (error) {
      showToast("Could not load images: " + error.message, "error");
      imageCountLabel.textContent = "Error loading images.";
      return;
    }

    allImages = data || [];
    renderGallery();
  }

  function renderGallery() {
    const searchTerm = searchInput.value.trim().toLowerCase();
    const selectedDate = dateFilterInput.value;

    if (searchTerm || selectedDate) {
      clearFiltersBtn.classList.remove("hidden");
    } else {
      clearFiltersBtn.classList.add("hidden");
    }

    const filtered = allImages.filter((item) => {
      const matchesName = item.file_name.toLowerCase().includes(searchTerm);
      let matchesDate = true;
      if (selectedDate) {
        const itemLocalDate = toLocalDateInputString(item.created_at);
        matchesDate = itemLocalDate === selectedDate;
      }
      return matchesName && matchesDate;
    });

    imageCountLabel.textContent = `Showing ${filtered.length} of ${allImages.length} image${allImages.length === 1 ? "" : "s"}`;
    galleryGrid.innerHTML = "";

    if (filtered.length === 0) {
      emptyState.classList.remove("hidden");
      emptyStateMsg.textContent =
        allImages.length === 0
          ? "No images uploaded yet. Login as Admin to upload your first screenshot."
          : "No images match your search or selected date.";
      return;
    }

    emptyState.classList.add("hidden");

    filtered.forEach((img) => {
      const card = createImageCard(img);
      galleryGrid.appendChild(card);
    });
  }

  function createImageCard(img) {
    const card = document.createElement("article");
    card.className = "img-card";

    const thumbWrapper = document.createElement("div");
    thumbWrapper.className = "thumb-wrapper";
    thumbWrapper.title = "Tap to view full screen";
    thumbWrapper.addEventListener("click", () => openLightbox(img));

    const imageEl = document.createElement("img");
    imageEl.src = img.public_url;
    imageEl.alt = img.file_name;
    imageEl.loading = "lazy";

    const sizeBadge = document.createElement("span");
    sizeBadge.className = "thumb-badge";
    sizeBadge.textContent = formatBytes(img.file_size || 0);

    thumbWrapper.appendChild(imageEl);
    thumbWrapper.appendChild(sizeBadge);

    const cardBody = document.createElement("div");
    cardBody.className = "card-body";

    const metaDiv = document.createElement("div");
    metaDiv.className = "file-meta";

    const nameEl = document.createElement("div");
    nameEl.className = "file-name";
    nameEl.textContent = img.file_name;
    nameEl.title = img.file_name;

    const dateEl = document.createElement("div");
    dateEl.className = "file-date";
    dateEl.textContent = formatDateTime(img.created_at);

    metaDiv.appendChild(nameEl);
    metaDiv.appendChild(dateEl);

    const actionsDiv = document.createElement("div");
    actionsDiv.className = "card-actions";

    const copyLinkBtn = document.createElement("button");
    copyLinkBtn.type = "button";
    copyLinkBtn.className = "action-btn primary-action";
    copyLinkBtn.innerHTML = `
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
      <span>Copy Image Link</span>
    `;
    copyLinkBtn.addEventListener("click", () => {
      copyToClipboard(img.public_url, "Direct Image Link copied for ChatGPT!");
    });

    const copyMdBtn = document.createElement("button");
    copyMdBtn.type = "button";
    copyMdBtn.className = "action-btn";
    copyMdBtn.innerHTML = `
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path></svg>
      <span>Copy Markdown Link</span>
    `;
    copyMdBtn.addEventListener("click", () => {
      const markdownText = `![PurePath Screenshot](${img.public_url})`;
      copyToClipboard(markdownText, "Markdown Image Link copied!");
    });

    const openImgLink = document.createElement("a");
    openImgLink.href = img.public_url;
    openImgLink.target = "_blank";
    openImgLink.rel = "noopener noreferrer";
    openImgLink.className = "action-btn";
    openImgLink.innerHTML = `
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1="10" y1="14" x2="21" y2="3"></line></svg>
      <span>Open Image</span>
    `;

    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "action-btn delete-action";
    deleteBtn.innerHTML = `
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
      <span>Delete Image</span>
    `;

    const isOwner = currentUser && img.user_id === currentUser.id;
    if (!isOwner) {
      deleteBtn.disabled = true;
      deleteBtn.style.opacity = "0.45";
      deleteBtn.style.cursor = "not-allowed";
      deleteBtn.title = "Admin login required to delete";
    } else {
      deleteBtn.addEventListener("click", () => promptDeleteImage(img));
    }

    actionsDiv.appendChild(copyLinkBtn);
    actionsDiv.appendChild(copyMdBtn);
    actionsDiv.appendChild(openImgLink);
    actionsDiv.appendChild(deleteBtn);

    cardBody.appendChild(metaDiv);
    cardBody.appendChild(actionsDiv);

    card.appendChild(thumbWrapper);
    card.appendChild(cardBody);

    return card;
  }

  searchInput.addEventListener("input", renderGallery);
  dateFilterInput.addEventListener("change", renderGallery);

  clearFiltersBtn.addEventListener("click", () => {
    searchInput.value = "";
    dateFilterInput.value = "";
    renderGallery();
  });

  refreshBtn.addEventListener("click", async () => {
    await fetchImages();
    showToast("Gallery refreshed.");
  });

  function openLightbox(img) {
    activeLightboxImage = img;
    lightboxImg.src = img.public_url;
    lightboxTitle.textContent = img.file_name;
    lightboxDate.textContent = formatDateTime(img.created_at);
    lbOpenOriginalBtn.href = img.public_url;
    lightboxModal.classList.remove("hidden");
  }

  function closeLightbox() {
    lightboxModal.classList.add("hidden");
    lightboxImg.src = "";
    activeLightboxImage = null;
  }

  closeLightboxBtn.addEventListener("click", closeLightbox);
  lightboxModal.addEventListener("click", (e) => {
    if (e.target === lightboxModal || e.target.id === "lightboxBody") {
      closeLightbox();
    }
  });

  lbCopyLinkBtn.addEventListener("click", () => {
    if (activeLightboxImage) {
      copyToClipboard(activeLightboxImage.public_url, "Direct Image Link copied!");
    }
  });

  lbCopyMdBtn.addEventListener("click", () => {
    if (activeLightboxImage) {
      copyToClipboard(
        `![PurePath Screenshot](${activeLightboxImage.public_url})`,
        "Markdown Link copied!"
      );
    }
  });

  function promptDeleteImage(img) {
    if (!currentUser || img.user_id !== currentUser.id) {
      showToast("Unauthorized: You can only delete your own uploads.", "error");
      return;
    }
    imagePendingDelete = img;
    deleteTargetName.textContent = img.file_name;
    deleteModal.classList.remove("hidden");
  }

  function closeDeleteModalDialog() {
    deleteModal.classList.add("hidden");
    imagePendingDelete = null;
  }

  closeDeleteModal.addEventListener("click", closeDeleteModalDialog);
  cancelDeleteBtn.addEventListener("click", closeDeleteModalDialog);

  confirmDeleteBtn.addEventListener("click", async () => {
    if (!supabaseClient || !currentUser || !imagePendingDelete || !appConfig) {
      return;
    }

    const target = imagePendingDelete;
    confirmDeleteBtn.disabled = true;
    confirmDeleteBtn.textContent = "Deleting...";

    const { error: storageErr } = await supabaseClient.storage
      .from(appConfig.BUCKET_NAME)
      .remove([target.storage_path]);

    if (storageErr) {
      showToast("Storage delete failed: " + storageErr.message, "error");
      confirmDeleteBtn.disabled = false;
      confirmDeleteBtn.textContent = "Yes, Delete";
      return;
    }

    const { error: dbErr } = await supabaseClient
      .from(appConfig.TABLE_NAME)
      .delete()
      .eq("id", target.id)
      .eq("user_id", currentUser.id);

    confirmDeleteBtn.disabled = false;
    confirmDeleteBtn.textContent = "Yes, Delete";
    closeDeleteModalDialog();

    if (dbErr) {
      showToast("Database delete failed: " + dbErr.message, "error");
      return;
    }

    allImages = allImages.filter((item) => item.id !== target.id);
    renderGallery();
    showToast("Image deleted permanently.", "success");
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      loginModal.classList.add("hidden");
      closeLightbox();
      closeDeleteModalDialog();
    }
  });

  function formatBytes(bytes) {
    if (!bytes || bytes === 0) return "0 KB";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
  }

  function formatDateTime(isoString) {
    const date = new Date(isoString);
    return date.toLocaleString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  }

  function toLocalDateInputString(isoString) {
    const d = new Date(isoString);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  (async function boot() {
    initTheme();
    const ready = await initSupabase();
    if (ready) {
      await fetchImages();
    }
  })();
})();
