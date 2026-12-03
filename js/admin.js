(() => {
  "use strict";

  const LOCAL_KEY = "invite_config_preview";
  const editor = document.getElementById("editor");
  const status = document.getElementById("admin-status");
  const authPanel = document.getElementById("admin-auth");
  const authRepoInput = document.getElementById("auth-repo");
  const authTokenInput = document.getElementById("auth-token");
  const authStatus = document.getElementById("auth-status");
  const repoInput = document.getElementById("repo");
  const imageKeys = new Set(["bg", "photo", "object", "image", "thanksImage"]);
  const labels = {
    baby: "아이 정보", name: "아이 이름", fullName: "아이 전체 이름", event: "돌잔치 일정 및 장소",
    date: "날짜와 시간", place: "장소명", address: "주소", lat: "위도", lng: "경도",
    phone: "안내 전화번호", mapLinks: "지도 링크", naver: "네이버 지도 URL", kakao: "카카오맵 URL",
    hero: "표지 이미지", bg: "표지 배경", photo: "표지 사진", object: "표지 장식 이미지",
    thanksImage: "감사 인사 사진", message: "초대 문구", parents: "부모님", role: "관계", name: "이름",
    story: "성장일기", date: "날짜", title: "한마디", image: "사진", family: "가족 소개",
    nickname: "별명", qna: "가족 Q&A", q: "질문", a: "답변", galleryPageSize: "갤러리 한 번에 표시할 사진 수",
    galleryMax: "갤러리 최대 사진 수", gallery: "갤러리 사진", youtubeId: "YouTube 영상 ID",
    transport: "교통 안내", icon: "아이콘", text: "내용", info: "안내사항", accounts: "마음 전하실 곳 계좌",
    who: "예금주", bank: "은행", number: "계좌번호", rsvp: "참석 의사 전달", formUrl: "참석 폼 URL",
    smsTo: "문자 수신 번호", guestbookTitle: "방명록 제목", guestbookUrl: "방명록 URL", bgm: "배경 음악 URL"
  };
  const templates = {
    parents: { role: "아빠", name: "", phone: "" },
    story: { date: "", title: "", image: "" },
    family: { role: "", name: "", nickname: "", image: "" },
    transport: { icon: "", title: "", text: "" },
    info: { icon: "", title: "", text: "" },
    accounts: { who: "", bank: "", number: "" },
    gallery: ""
  };
  const editorPages = [
    { key: "story", title: "성장일기", description: "성장일기 항목과 사진을 관리합니다." },
    { key: "gallery", title: "갤러리", description: "갤러리 사진을 추가하고 순서를 관리합니다." },
    { key: "hero", title: "표지 이미지", description: "초대장 표지에 표시할 이미지를 관리합니다." },
    { key: "thanksImage", title: "감사인사 사진", description: "감사 인사 영역에 표시할 사진을 관리합니다." },
    { key: "message", title: "초대 문구", description: "초대 문구를 한 입력란에 여러 줄로 작성합니다." },
    { key: "other", title: "기타 설정", description: "나머지 초대장 설정을 관리합니다." }
  ];
  const dedicatedPageKeys = new Set(["story", "gallery", "hero", "thanksImage", "message"]);
  let config;
  let isBusy = false;
  let githubToken = "";

  const clone = (value) => JSON.parse(JSON.stringify(value));
  const escapeHtml = (value) => String(value == null ? "" : value)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  const labelFor = (key, path) => {
    if (key === "name" && path.split(".")[0] === "baby") return "아이 이름";
    if (key === "value") return path.split(".")[0] === "gallery" ? "사진 경로" : "문구";
    return labels[key] || key;
  };
  const isImageField = (path, key) => imageKeys.has(key) || path.split(".")[0] === "gallery";
  const safePreviewUrl = (value) => {
    const url = String(value || "").trim();
    if (/^javascript:/i.test(url) || /^data:(?!image\/)/i.test(url)) return "";
    return url;
  };
  const setStatus = (message, isError = false) => {
    status.textContent = message;
    status.classList.toggle("is-error", isError);
  };
  const setAuthStatus = (message, isError = false) => {
    authStatus.textContent = message;
    authStatus.classList.toggle("is-error", isError);
  };
  const pathParts = (path) => path.split(".").map((part) => /^\d+$/.test(part) ? Number(part) : part);
  const getAt = (object, path) => pathParts(path).reduce((value, part) => value == null ? undefined : value[part], object);
  const setAt = (object, path, value) => {
    const parts = pathParts(path);
    const key = parts.pop();
    const parent = parts.reduce((value, part) => value[part], object);
    parent[key] = value;
  };

  function renderField(key, value, path, depth) {
    const title = labelFor(key, path);
    if (path === "message") {
      const message = Array.isArray(value) ? value.join("\n") : String(value || "");
      return `<label class="field-control"><span class="field-label">${escapeHtml(title)}</span><textarea data-path="message" rows="10" placeholder="한 줄에 문장 하나씩 입력하세요.">${escapeHtml(message)}</textarea></label>`;
    }
    if (key === "qna") {
      const enabled = value !== null;
      return `<div class="field-control"><label class="editor-toggle"><input type="checkbox" data-enable-qna="${escapeHtml(path)}"${enabled ? " checked" : ""}> 가족 Q&A 사용</label>${enabled ? renderObject(value, path, title, depth + 1) : ""}</div>`;
    }
    if (value === null) {
      return "";
    }
    if (Array.isArray(value)) {
      const items = value.map((item, index) => {
        const itemPath = `${path}.${index}`;
        const inner = item && typeof item === "object"
          ? renderObject(item, itemPath, `${title} ${index + 1}`, depth + 1)
          : renderField("value", item, itemPath, depth + 1);
        const moveUp = index > 0 ? `<button type="button" aria-label="위로" data-move="${escapeHtml(path)}" data-index="${index}" data-direction="-1">↑</button>` : "";
        const moveDown = index < value.length - 1 ? `<button type="button" aria-label="아래로" data-move="${escapeHtml(path)}" data-index="${index}" data-direction="1">↓</button>` : "";
        return `<div class="array-item"><div class="array-item-head"><span>${escapeHtml(title)} ${index + 1}</span><div class="array-controls">${moveUp}${moveDown}<button type="button" aria-label="삭제" data-remove="${escapeHtml(path)}" data-index="${index}">×</button></div></div><div class="array-fields">${inner}</div></div>`;
      }).join("");
      const addLabel = path === "gallery" ? "사진 추가" : "항목 추가";
      return `<div class="field-control"><span class="field-label">${escapeHtml(title)}</span><div class="editor-array">${items}</div><button class="add-item" type="button" data-add="${escapeHtml(path)}">+ ${addLabel}</button></div>`;
    }
    if (value && typeof value === "object") return renderObject(value, path, title, depth + 1);

    const imageField = isImageField(path, key) && typeof value === "string";
    const multiline = typeof value === "string" && (["message", "text", "address", "a"].includes(key) || value.length > 90);
    const imageHint = {
      "hero.bg": "표지 전체 배경 이미지",
      "hero.photo": "인물 사진만 첨부하세요. 표지에서 중앙 사진 틀에 표시됩니다.",
      "hero.object": "투명 배경 장식 이미지입니다. 배경 위, 인물 사진 위에 겹쳐집니다."
    }[path];
    const control = imageField ? `
      <div class="image-control">
        <img class="image-preview" src="${escapeHtml(safePreviewUrl(value))}" alt="${escapeHtml(title)} 미리보기" onerror="this.style.opacity='.2'">
        <div class="image-control-body">
          <input type="text" data-path="${escapeHtml(path)}" value="${escapeHtml(value)}" placeholder="images/파일명 또는 이미지 URL">
          <input type="file" accept="image/*" aria-label="${escapeHtml(title)} 파일 선택" data-image-path="${escapeHtml(path)}">
          <span class="image-help">${escapeHtml(imageHint || "이미지를 선택하거나 경로/URL을 입력하세요.")}</span>
        </div>
      </div>` : multiline
      ? `<textarea data-path="${escapeHtml(path)}" rows="3">${escapeHtml(value)}</textarea>`
      : `<input type="text" data-path="${escapeHtml(path)}" value="${escapeHtml(value)}">`;
    return `<label class="field-control"><span class="field-label">${escapeHtml(title)}</span>${control}</label>`;
  }

  function renderObject(object, path, title, depth) {
    const fields = Object.keys(object).map((key) => renderField(key, object[key], `${path}.${key}`, depth + 1)).join("");
    if (depth <= 1) return `<section class="editor-group"><h2>${escapeHtml(title)}</h2><div class="editor-fields">${fields}</div></section>`;
    return `<div class="editor-object"><p class="editor-object-title">${escapeHtml(title)}</p>${fields}</div>`;
  }

  function renderEditor() {
    const pageKey = location.hash.slice(1) || "home";
    const page = editorPages.find((item) => item.key === pageKey);
    if (!page) {
      editor.innerHTML = `<section class="editor-group"><h2>편집 메뉴</h2><p>관리할 항목을 선택해 주세요.</p><div class="editor-home">${editorPages.map((item) => `<a class="editor-home-card" href="#${item.key}"><strong>${escapeHtml(item.title)}</strong><span>${escapeHtml(item.description)}</span></a>`).join("")}</div></section>`;
      return;
    }

    let fields;
    if (page.key === "other") {
      fields = Object.keys(config).filter((key) => !dedicatedPageKeys.has(key))
        .map((key) => renderField(key, config[key], key, 0)).join("");
      fields = `<section class="editor-group"><h2>${escapeHtml(page.title)}</h2><div class="editor-fields">${fields}</div></section>`;
    } else if (page.key === "hero") {
      fields = renderObject(config.hero, "hero", page.title, 1);
    } else if (page.key === "thanksImage") {
      fields = `<section class="editor-group"><h2>${escapeHtml(page.title)}</h2><div class="editor-fields">${renderField(page.key, config[page.key], page.key, 0)}</div></section>`;
    } else {
      fields = `<section class="editor-group"><h2>${escapeHtml(page.title)}</h2><div class="editor-fields">${renderField(page.key, config[page.key], page.key, 0)}</div></section>`;
    }
    editor.innerHTML = `<section class="editor-page-heading"><a href="#home">← 편집 메뉴</a><h2>${escapeHtml(page.title)}</h2><p>${escapeHtml(page.description)}</p></section>${fields}`;
  }

  function defaultItem(path) {
    const key = path.split(".").pop();
    if (Object.prototype.hasOwnProperty.call(templates, key)) return clone(templates[key]);
    return "";
  }

  function resizeImage(file) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      const objectUrl = URL.createObjectURL(file);
      image.onload = () => {
        URL.revokeObjectURL(objectUrl);
        const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        const context = canvas.getContext("2d");
        if (!context) {
          reject(new Error("이미지 편집 기능을 사용할 수 없습니다."));
          return;
        }
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        const type = file.type === "image/png" ? "image/png" : "image/jpeg";
        canvas.toBlob((blob) => {
          if (!blob) {
            reject(new Error("이미지를 변환하지 못했습니다."));
            return;
          }
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => reject(new Error("이미지 파일을 읽지 못했습니다."));
          reader.readAsDataURL(blob);
        }, type, .88);
      };
      image.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        reject(new Error("이미지를 열 수 없습니다. 다른 파일을 선택해 주세요."));
      };
      image.src = objectUrl;
    });
  }

  function lockEditor(locked) {
    isBusy = locked;
    document.querySelectorAll(".admin-publish button, .admin-publish input").forEach((element) => { element.disabled = locked; });
    editor.querySelectorAll("button, input, textarea").forEach((element) => { element.disabled = locked; });
  }

  function savePreview() {
    try {
      localStorage.setItem(LOCAL_KEY, JSON.stringify(config));
      setStatus("이 브라우저에 미리보기를 저장했습니다. 초대장 보기에서 확인할 수 있습니다.");
    } catch (error) {
      setStatus("브라우저 저장 공간이 부족합니다. 사진 수를 줄이거나 GitHub에 바로 게시해 주세요.", true);
    }
  }

  function downloadConfig() {
    const blob = new Blob([`${JSON.stringify(config, null, 2)}\n`], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "content.json";
    anchor.click();
    URL.revokeObjectURL(url);
    setStatus("content.json 파일을 내보냈습니다.");
  }

  function collectImages(value, path = "", files = []) {
    if (Array.isArray(value)) {
      value.forEach((item, index) => collectImages(item, `${path}.${index}`, files));
    } else if (value && typeof value === "object") {
      Object.keys(value).forEach((key) => collectImages(value[key], path ? `${path}.${key}` : key, files));
    } else if (typeof value === "string" && /^data:image\/(png|jpeg|webp);base64,/i.test(value)) {
      files.push({ path, data: value });
    }
    return files;
  }

  function setImagePath(object, path, value) {
    setAt(object, path, value);
  }

  async function githubRequest(url, token, options = {}) {
    const response = await fetch(url, {
      ...options,
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${token}`,
        "X-GitHub-Api-Version": "2022-11-28",
        ...(options.headers || {})
      }
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      const details = body.message || `HTTP ${response.status}`;
      if (response.status === 401) throw new Error("토큰이 올바르지 않거나 만료되었습니다.");
      if (response.status === 403 || response.status === 404) throw new Error("저장소를 찾을 수 없거나 토큰에 Contents 쓰기 권한이 없습니다.");
      if (response.status === 409 || response.status === 422) throw new Error("저장소가 변경되었거나 게시 요청이 거부되었습니다. 다시 시도해 주세요.");
      throw new Error(`GitHub 저장 실패: ${details}`);
    }
    return body;
  }

  async function publishToGitHub() {
    const repo = repoInput.value.trim();
    const token = githubToken;
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error("저장소를 계정명/저장소명 형식으로 입력해 주세요.");
    if (!token) throw new Error("먼저 GitHub 계정 확인을 완료해 주세요.");
    const api = `https://api.github.com/repos/${repo.split("/").map(encodeURIComponent).join("/")}`;
    const headers = { "Content-Type": "application/json" };
    const repository = await githubRequest(api, token);
    const branch = repository.default_branch;
    if (!branch) throw new Error("저장소의 기본 브랜치를 확인할 수 없습니다.");
    const refUrl = `${api}/git/ref/heads/${encodeURIComponent(branch)}`;
    const ref = await githubRequest(refUrl, token);
    const commit = await githubRequest(`${api}/git/commits/${ref.object.sha}`, token);
    const newTree = [];
    const publishConfig = clone(config);
    const files = collectImages(publishConfig);
    let sequence = 0;
    for (const file of files) {
      sequence += 1;
      const match = file.data.match(/^data:(image\/(?:png|jpeg|webp));base64,(.+)$/i);
      if (!match) continue;
      const extension = match[1].toLowerCase() === "image/png" ? "png" : "jpg";
      const path = `images/uploads/${Date.now()}-${sequence}.${extension}`;
      const blob = await githubRequest(`${api}/git/blobs`, token, {
        method: "POST", headers,
        body: JSON.stringify({ content: match[2], encoding: "base64" })
      });
      newTree.push({ path, mode: "100644", type: "blob", sha: blob.sha });
      setImagePath(publishConfig, file.path, path);
    }
    const configBlob = await githubRequest(`${api}/git/blobs`, token, {
      method: "POST", headers,
      body: JSON.stringify({ content: `${JSON.stringify(publishConfig, null, 2)}\n`, encoding: "utf-8" })
    });
    newTree.push({ path: "content.json", mode: "100644", type: "blob", sha: configBlob.sha });
    const tree = await githubRequest(`${api}/git/trees`, token, {
      method: "POST", headers,
      body: JSON.stringify({ base_tree: commit.tree.sha, tree: newTree })
    });
    const newCommit = await githubRequest(`${api}/git/commits`, token, {
      method: "POST", headers,
      body: JSON.stringify({
        message: "초대장 내용 및 이미지 수정",
        tree: tree.sha,
        parents: [ref.object.sha]
      })
    });
    await githubRequest(`${api}/git/refs/heads/${encodeURIComponent(branch)}`, token, {
      method: "PATCH", headers,
      body: JSON.stringify({ sha: newCommit.sha, force: false })
    });
    config = publishConfig;
    localStorage.removeItem(LOCAL_KEY);
    renderEditor();
    setStatus("GitHub에 게시했습니다. Pages 배포가 완료되면 변경 내용이 공개됩니다.");
  }

  async function authenticateAdmin() {
    const repo = authRepoInput.value.trim();
    const token = authTokenInput.value.trim();
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error("저장소를 계정명/저장소명 형식으로 입력해 주세요.");
    if (!token) throw new Error("Fine-grained 토큰을 입력해 주세요.");
    const api = `https://api.github.com/repos/${repo.split("/").map(encodeURIComponent).join("/")}`;
    const repository = await githubRequest(api, token);
    if (!repository.permissions || repository.permissions.push !== true) {
      throw new Error("이 저장소에 쓰기 권한이 있는 계정만 관리자로 사용할 수 있습니다.");
    }
    githubToken = token;
    repoInput.value = repo;
    authTokenInput.value = "";
    authPanel.hidden = true;
    document.querySelector(".admin-publish").hidden = false;
    editor.hidden = false;
    setStatus("GitHub 저장소 쓰기 권한을 확인했습니다.");
  }

  editor.addEventListener("input", (event) => {
    const path = event.target.dataset.path;
    if (path) {
      const previous = getAt(config, path);
      const value = typeof previous === "number" && event.target.value.trim() !== "" ? Number(event.target.value) : event.target.value;
      setAt(config, path, path === "message" && Array.isArray(previous) ? value.split(/\r?\n/) : value);
      if (isImageField(path, path.split(".").pop())) {
        const preview = event.target.closest(".image-control")?.querySelector(".image-preview");
        if (preview) preview.src = safePreviewUrl(value);
      }
    }
  });

  editor.addEventListener("change", async (event) => {
    const fileInput = event.target.closest("[data-image-path]");
    if (fileInput && fileInput.files && fileInput.files[0]) {
      lockEditor(true);
      setStatus("이미지를 최적화하고 있습니다.");
      try {
        const dataUrl = await resizeImage(fileInput.files[0]);
        const path = fileInput.dataset.imagePath;
        setAt(config, path, dataUrl);
        renderEditor();
        setStatus("이미지를 추가했습니다. 변경 내용을 저장하거나 게시하세요.");
      } catch (error) {
        setStatus(error.message, true);
      } finally {
        lockEditor(false);
      }
      return;
    }
    const qnaToggle = event.target.closest("[data-enable-qna]");
    if (qnaToggle) {
      setAt(config, qnaToggle.dataset.enableQna, qnaToggle.checked ? { q: "", a: "" } : null);
      renderEditor();
    }
  });

  editor.addEventListener("click", (event) => {
    const add = event.target.closest("[data-add]");
    if (add) {
      const array = getAt(config, add.dataset.add);
      array.push(defaultItem(add.dataset.add));
      renderEditor();
      return;
    }
    const remove = event.target.closest("[data-remove]");
    if (remove) {
      getAt(config, remove.dataset.remove).splice(Number(remove.dataset.index), 1);
      renderEditor();
      return;
    }
    const move = event.target.closest("[data-move]");
    if (move) {
      const array = getAt(config, move.dataset.move);
      const index = Number(move.dataset.index);
      const destination = index + Number(move.dataset.direction);
      [array[index], array[destination]] = [array[destination], array[index]];
      renderEditor();
    }
  });

  document.getElementById("preview-save").addEventListener("click", savePreview);
  document.getElementById("authenticate").addEventListener("click", async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    setAuthStatus("저장소 권한을 확인하고 있습니다.");
    try {
      await authenticateAdmin();
    } catch (error) {
      githubToken = "";
      authTokenInput.value = "";
      setAuthStatus(error.message || "인증하지 못했습니다.", true);
    } finally {
      button.disabled = false;
    }
  });
  document.getElementById("logout").addEventListener("click", () => {
    githubToken = "";
    repoInput.value = "";
    document.querySelector(".admin-publish").hidden = true;
    editor.hidden = true;
    authPanel.hidden = false;
    setAuthStatus("잠겼습니다. 다시 편집하려면 GitHub 인증이 필요합니다.");
  });
  document.getElementById("preview-clear").addEventListener("click", () => {
    localStorage.removeItem(LOCAL_KEY);
    setStatus("브라우저 미리보기 저장을 초기화했습니다. 페이지를 새로고침하면 기본 설정으로 표시됩니다.");
  });
  document.getElementById("publish").addEventListener("click", async () => {
    lockEditor(true);
    setStatus("GitHub 저장소에 게시하고 있습니다. 잠시 기다려 주세요.");
    try {
      await publishToGitHub();
    } catch (error) {
      setStatus(error.message || "게시하지 못했습니다.", true);
    } finally {
      lockEditor(false);
    }
  });
  document.getElementById("export").addEventListener("click", downloadConfig);
  document.getElementById("import").addEventListener("change", async (event) => {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    try {
      const imported = JSON.parse(await file.text());
      if (!imported.baby || !imported.event || !imported.hero) throw new Error("초대장 설정에 baby, event, hero 항목이 필요합니다.");
      config = imported;
      renderEditor();
      setStatus("설정을 불러왔습니다. 저장하거나 게시해 주세요.");
    } catch (error) {
      setStatus(`JSON을 불러오지 못했습니다: ${error.message}`, true);
    } finally {
      event.target.value = "";
    }
  });

  window.addEventListener("hashchange", renderEditor);

  async function init() {
    try {
      const localPreview = localStorage.getItem(LOCAL_KEY);
      if (localPreview) {
        try {
          config = JSON.parse(localPreview);
        } catch (error) {
          localStorage.removeItem(LOCAL_KEY);
        }
      }
      if (!config) {
        const response = await fetch("content.json", { cache: "no-cache" });
        if (!response.ok) throw new Error(`설정 파일을 불러오지 못했습니다. (${response.status})`);
        config = await response.json();
      }
      if (!config || !config.baby || !config.event || !config.hero) throw new Error("content.json의 필수 설정이 없습니다.");
      const pathSegments = location.pathname.split("/").filter(Boolean);
      authRepoInput.value = location.hostname.endsWith(".github.io")
        ? `${location.hostname.split(".")[0]}/${pathSegments[0] || `${location.hostname.split(".")[0]}.github.io`}`
        : "";
      renderEditor();
      document.querySelector(".admin-publish").hidden = true;
      editor.hidden = true;
    } catch (error) {
      editor.innerHTML = `<section class="editor-group"><h2>설정을 불러오지 못했습니다</h2><p>${escapeHtml(error.message)}</p></section>`;
      setStatus(error.message, true);
    }
  }

  init();
})();
