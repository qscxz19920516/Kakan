// ★ 花間小憩全站共用選單與盲盒自動同步模組
(function(){
    const GITHUB_OWNER = "qscxz19920516";
    const GITHUB_REPO = "Kakan";
    const SITE_VER = "20261217_v1";
    const TREE_CACHE_KEY = "huajian_kakan_raw_tree_" + SITE_VER + "_" + GITHUB_OWNER + "_" + GITHUB_REPO;
    const CACHE_KEY = "huajian_kakan_series_" + SITE_VER + "_" + GITHUB_OWNER + "_" + GITHUB_REPO;
    const EXCLUDED_FOLDERS = new Set([".github", "assets", "css", "js", "images", "img", "fonts", "職業", "職業介紹", "小卡", "小卡圖鑑", "角色圖鑑", "腳色圖鑑", "card", "cards", "御神籤", "遊戲攻略", "小說", "花間夜櫻抽卡", "花間夜櫻抽卡2", "花間夜櫻抽卡3", "花間夜櫻抽卡4"]);

    // ★ 1.【手動置頂＋顯示 NEW 標籤】
    // 寫在這裡的系列會「排在最上面」且旁邊自動顯示粉紅色 NEW 徽章（寫資料夾全名或簡稱皆可）
    const PINNED_NEW_SERIES = [
        "花間 × 水果精靈",
        "花間 × 女裝大佬",
        "花間 × 經典零食",
		"花間 × 蒸氣幻想",
        "花間 × 萬聖節",
        "花間 × 節慶",
		"花間 × 睡不著俱樂部",
		"花間 × 傳說Cosplay",
        "花間 × 動漫明星",
        "花間 × 魔劣生",
        "花間 × 約會大作戰"
    ];

    // ★ 2.【一般系列自訂排序】（接在置頂 NEW 系列之後，未列入的會照名稱排在後面）
    const SERIES_SORT_ORDER = [
        "花間 × 上弦",
        "花間 × 玩偶套裝",
        "花間 × 鬼滅之刃"
    ];

    const SITE_NAV_ITEMS = [
        { icon: "🏠", label: "首頁", href: "index.html" },
        { icon: "🎴", label: "小卡圖鑑", href: "card.html" },
        {
            type: "guide",
            icon: "📖",
            label: "遊戲攻略區",
            items: [
                { icon: "⚔️", label: "裝備詞條", tab: "gear_stats" },
                { icon: "🏰", label: "S6 副本門檻", tab: "s6_dungeon" },
                { icon: "🔥", label: "九轉技能", tab: "tier9_skills" }
            ]
        },
        { icon: "📚", label: "公會小說", href: "novel.html" },
        { type: "blindbox", icon: "🎁", label: "驚喜盲盒" },
        { icon: "🌸", label: "花間夜櫻抽卡", href: "gacha.html" },
        {
            type: "guildGames",
            icon: "🎮",
            label: "公會小遊戲",
            items: [
                { icon: "🥛", label: "喵喵乳糖挑戰", hash: "#meow-milk", handler: "openGame" },
                { icon: "🩴", label: "暴打小菜雞", hash: "#hit-meow", handler: "openGame1" },
                { icon: "🏆", label: "遊戲總排行榜", hash: "#leaderboard", handler: "openGlobalLeaderboardFromMenu" }
            ]
        }
    ];

    const FALLBACK_RAW = [
        { name: "袋裝零食", folder: "花間 × 袋裝零食", members: ["爆米花", "奶油曲奇", "棉花糖", "糖果球", "洋芋片", "巧克力"] },
        { name: "飲品", folder: "花間 × 飲品", members: ["哈密瓜午睡", "桃氣出逃", "莓有煩惱", "葡萄夜航", "橘子超載", "檸檬暴走", "藍色失重"] },
        { name: "童話反派", folder: "花間 × 童話反派", members: ["虎克船長", "後母", "烏蘇拉", "黑魔女", "賈方", "壞皇后"] },
        { name: "多巴胺女團", folder: "花間 × 多巴胺女團", members: ["C位", "Leader", "Rapper", "主唱", "主舞", "門面"] }
    ];

    let inflightTreePromise = null;

    function injectNewBadgeStyle() {
        if (document.getElementById('huajianNewBadgeStyle')) return;
        const style = document.createElement('style');
        style.id = 'huajianNewBadgeStyle';
        style.textContent = `
            .menu-new-badge{
                display:inline-flex;
                align-items:center;
                justify-content:center;
                background:linear-gradient(135deg,#ff4757,#ff6b81);
                color:#fff;
                font-size:.64rem;
                font-weight:900;
                padding:1px 6px;
                border-radius:999px;
                letter-spacing:.5px;
                margin-left:5px;
                box-shadow:0 2px 5px rgba(255,71,87,.32);
                vertical-align:middle;
                flex-shrink:0;
            }
        `;
        document.head.appendChild(style);
    }

    function getSeriesTheme(index) {
        const hue = Math.round((index * 137.508 + 28) % 360);
        const sat = index % 2 === 0 ? 74 : 66;
        const lightMain = index % 3 === 1 ? 45 : 50;
        const lightTop = Math.min(68, lightMain + 11);
        const lightBot = Math.max(34, lightMain - 9);
        return {
            color: `hsl(${hue}, ${sat}%, ${lightMain}%)`,
            softBg: `hsl(${hue}, 85%, 96%)`,
            bg: `linear-gradient(135deg, hsl(${hue}, ${sat}%, ${lightTop}%), hsl(${(hue + 14) % 360}, ${sat}%, ${lightBot}%))`
        };
    }

    function normalizeSeriesKey(name) {
        return String(name || '')
            .replace(/^花間\s*[×xX＊*]\s*/, '')
            .replace(/盒$/, '')
            .trim();
    }

    function extractShortSeriesName(folderName) {
        return String(folderName || '')
            .replace(/^花間\s*[×xX＊*]\s*/, '')
            .replace(/盒$/, '')
            .trim() || folderName;
    }

    function matchRuleIndex(list, displayName) {
        const normTarget = normalizeSeriesKey(displayName);
        return list.findIndex(rule => {
            const cleanRule = String(rule || '').trim();
            if (!cleanRule) return false;
            return cleanRule === displayName || normalizeSeriesKey(cleanRule) === normTarget;
        });
    }

    function isPinnedNewSeries(displayName) {
        return matchRuleIndex(PINNED_NEW_SERIES, displayName) !== -1;
    }

    function getCombinedOrderRank(displayName) {
        const newIdx = matchRuleIndex(PINNED_NEW_SERIES, displayName);
        if (newIdx !== -1) return newIdx;

        const sortIdx = matchRuleIndex(SERIES_SORT_ORDER, displayName);
        if (sortIdx !== -1) return 1000 + sortIdx;

        return 99999;
    }

    function buildConfigFromMap(targetMap) {
        const folderPaths = Object.keys(targetMap).sort((a, b) => {
            const nameA = targetMap[a].displayName;
            const nameB = targetMap[b].displayName;
            const rankA = getCombinedOrderRank(nameA);
            const rankB = getCombinedOrderRank(nameB);
            if (rankA !== rankB) return rankA - rankB;
            return nameA.localeCompare(nameB, 'zh-Hant', { numeric: true });
        });
        const autoConfig = {};
        folderPaths.forEach((relPath, idx) => {
            const info = targetMap[relPath];
            let shortName = extractShortSeriesName(info.displayName);
            if (autoConfig[shortName]) {
                shortName = info.displayName;
            }
            const theme = getSeriesTheme(idx);
            const num = String(idx + 1).padStart(2, '0');
            autoConfig[shortName] = {
                folder: relPath,
                displayFolder: info.displayName,
                isNew: isPinnedNewSeries(info.displayName),
                color: theme.color,
                softBg: theme.softBg,
                bg: theme.bg,
                seriesNo: `SERIES ${num}・${info.displayName}`,
                members: info.members
            };
        });
        return autoConfig;
    }

    function getFallbackConfig() {
        const map = {};
        FALLBACK_RAW.forEach(item => {
            map[item.folder] = { displayName: item.folder, members: item.members };
        });
        return buildConfigFromMap(map);
    }

    const MANIFEST_FILE = "repo-tree.json";
    const TREE_FALLBACK_KEY = "huajian_kakan_tree_fallback_v2_" + GITHUB_OWNER + "_" + GITHUB_REPO;
    const TREE_TTL_MS = 60 * 1000; // 讀取靜態 repo-tree.json 零 API 限流，60 秒自動刷新分頁快取

    async function fetchJsonWithTimeout(url, timeoutMs = 5000) {
        const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
        const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
        try {
            const res = await fetch(url, Object.assign({ cache: "no-store" }, controller ? { signal: controller.signal } : {}));
            if (!res.ok) return null;
            return await res.json();
        } catch (e) {
            return null;
        } finally {
            if (timer) clearTimeout(timer);
        }
    }

    async function fetchStaticManifest() {
        const ts = Date.now();
        // 同時讀取 GitHub Pages 同源檔與 raw.githubusercontent.com，取 generatedAt 較新的版本
        // 即使 GitHub Pages 尚未重新部署完成，也能即時拿到 GitHub Actions 剛更新好的清單，完全不打 api.github.com
        const candidates = [
            `${MANIFEST_FILE}?_=${ts}`,
            `https://raw.githubusercontent.com/${GITHUB_OWNER}/${GITHUB_REPO}/main/${MANIFEST_FILE}?_=${ts}`
        ];
        const results = await Promise.all(candidates.map(u => fetchJsonWithTimeout(u, 5000)));
        let best = null;
        for (const data of results) {
            if (data && Array.isArray(data.tree) && data.tree.length > 0) {
                const genAt = Number(data.generatedAt || 0);
                if (!best || genAt > Number(best.generatedAt || 0)) {
                    best = data;
                }
            }
        }
        return best ? best.tree : null;
    }

    function readLocalFallbackTree() {
        try {
            const fb = JSON.parse(localStorage.getItem(TREE_FALLBACK_KEY) || "null");
            if (Array.isArray(fb) && fb.length > 0) return fb;
        } catch (e) {}
        return null;
    }

    async function fetchRepoTree(bypassCache = false) {
        if (!bypassCache) {
            try {
                const cached = sessionStorage.getItem(TREE_CACHE_KEY);
                if (cached) {
                    const parsed = JSON.parse(cached);
                    if (parsed && typeof parsed === "object" && Array.isArray(parsed.tree) && parsed.tree.length > 0) {
                        if (Date.now() - (parsed.ts || 0) < TREE_TTL_MS) {
                            return parsed.tree;
                        }
                    }
                }
            } catch (e) {}
        }

        // 離線或休眠斷網時直接回傳本機備份，避免背景一直噴連線失敗紅字
        if (typeof navigator !== "undefined" && navigator.onLine === false) {
            return readLocalFallbackTree();
        }

        if (inflightTreePromise && !bypassCache) {
            return inflightTreePromise;
        }

        inflightTreePromise = (async () => {
            // 1. 優先讀取 GitHub Actions 自動產生的靜態 repo-tree.json（零 API 限流）
            const staticTree = await fetchStaticManifest();
            if (Array.isArray(staticTree) && staticTree.length > 0) {
                try {
                    sessionStorage.setItem(TREE_CACHE_KEY, JSON.stringify({ ts: Date.now(), tree: staticTree }));
                    localStorage.setItem(TREE_FALLBACK_KEY, JSON.stringify(staticTree));
                } catch (e) {}
                return staticTree;
            }

            // 2. 僅在 repo-tree.json 尚未建立時才退回 GitHub API（直接查 main/master，不浪費額外請求）
            for (const br of ["main", "master"]) {
                const data = await fetchJsonWithTimeout(
                    `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/git/trees/${encodeURIComponent(br)}?recursive=1`,
                    6000
                );
                if (data && Array.isArray(data.tree) && data.tree.length > 0) {
                    try {
                        sessionStorage.setItem(TREE_CACHE_KEY, JSON.stringify({ ts: Date.now(), tree: data.tree }));
                        localStorage.setItem(TREE_FALLBACK_KEY, JSON.stringify(data.tree));
                    } catch (e) {}
                    return data.tree;
                }
            }

            // 3. 網路異常時退回最近一次成功取得的真實清單
            return readLocalFallbackTree();
        })();

        try {
            return await inflightTreePromise;
        } finally {
            inflightTreePromise = null;
        }
    }

    function getCurrentPageFile() {
        const path = window.location.pathname.split('/').pop();
        return (!path || path === '') ? 'index.html' : path.toLowerCase();
    }

    function mountGlobalDrawer() {
        injectNewBadgeStyle();
        const drawerList = document.querySelector('#drawer .drawer-list');
        if (!drawerList) return;

        const curFile = getCurrentPageFile();
        const isHome = curFile === 'index.html';
        const isGuide = curFile === 'guide.html';
        const activeGuideTab = isGuide
            ? (window.activeCatId || new URLSearchParams(window.location.search).get('tab') || 'gear_stats')
            : '';
        let html = '';

        SITE_NAV_ITEMS.forEach(item => {
            if (item.type === 'guide') {
                const guideItemsHtml = item.items.map(g => {
                    const isCur = isGuide && activeGuideTab === g.tab;
                    const clickAttr = isGuide ? `onclick="goGuide(event, '${g.tab}')"` : '';
                    return `<li>
                        <a href="guide.html?tab=${g.tab}" data-guide-tab="${g.tab}" class="${isCur ? 'current' : ''}" ${clickAttr}>
                            <span>${g.icon} ${g.label}</span>
                            <span class="arrow">&gt;</span>
                        </a>
                    </li>`;
                }).join('');
                html += `<li>
                    <div class="sub-toggle" onclick="toggleGuideSubMenu()" aria-expanded="${isGuide ? 'true' : 'false'}" aria-controls="guideSubMenu">
                        <span>${item.icon} ${item.label}</span>
                        <span class="arrow${isGuide ? ' rot' : ''}" id="guideSubArrow">&gt;</span>
                    </div>
                    <ul class="submenu${isGuide ? ' open' : ''}" id="guideSubMenu">${guideItemsHtml}</ul>
                </li>`;
            } else if (item.type === 'blindbox') {
                html += `<li>
                    <div class="sub-toggle" id="blindboxSubToggle" onclick="toggleSubMenu()" aria-controls="subMenu">
                        <span>${item.icon} ${item.label}</span>
                        <span class="arrow" id="subArrow">&gt;</span>
                    </div>
                    <ul class="submenu" id="subMenu"></ul>
                </li>`;
            } else if (item.type === 'guildGames') {
                const gamesHtml = item.items.map(game => {
                    const isCur = isHome && window.location.hash === game.hash;
                    const href = isHome ? game.hash : `index.html${game.hash}`;
                    const clickAttr = isHome ? `onclick="${game.handler}(event)"` : '';
                    return `<li>
                        <a href="${href}" class="${isCur ? 'current' : ''}" ${clickAttr}>
                            <span>${game.icon} ${game.label}</span>
                            <span class="arrow">&gt;</span>
                        </a>
                    </li>`;
                }).join('');
                html += `<li>
                    <div class="sub-toggle" onclick="toggleGuildGames()" aria-expanded="false" aria-controls="gameSubMenu">
                        <span>${item.icon} ${item.label}</span>
                        <span class="arrow" id="gameSubArrow">&gt;</span>
                    </div>
                    <ul class="submenu" id="gameSubMenu">${gamesHtml}</ul>
                </li>`;
            } else {
                const isCur = curFile === (item.href || '').toLowerCase();
                html += `<li>
                    <a href="${item.href}" class="${isCur ? 'current' : ''}">
                        <span>${item.icon} ${item.label}</span>
                        <span class="arrow">&gt;</span>
                    </a>
                </li>`;
            }
        });

        drawerList.innerHTML = html;
    }

    async function fetchAllSeries(bypassCache = false) {
        if (!bypassCache) {
            try {
                const cached = sessionStorage.getItem(CACHE_KEY);
                if (cached) {
                    const parsed = JSON.parse(cached);
                    if (Object.keys(parsed).length > 0) return parsed;
                }
            } catch (e) {}
        }

        const tree = await fetchRepoTree(bypassCache);
        if (tree && tree.length > 0) {
            const folderMap = {};
            tree.forEach(item => {
                if (item.type !== 'blob') return;
                if (!/\.(jpg|jpeg|png|webp|gif)$/i.test(item.path)) return;

                const parts = item.path.split('/');
                if (parts.length < 2) return;

                const fileName = parts[parts.length - 1];
                const parentFolderName = parts[parts.length - 2];
                const folderRelPath = parts.slice(0, -1).join('/');
                const memberName = fileName.replace(/\.(jpg|jpeg|png|webp|gif)$/i, '');

                if (EXCLUDED_FOLDERS.has(parentFolderName.toLowerCase())) return;
                if (parts.some(p => EXCLUDED_FOLDERS.has(p.toLowerCase()))) return;

                if (!folderMap[folderRelPath]) {
                    folderMap[folderRelPath] = { displayName: parentFolderName, members: [] };
                }
                if (!folderMap[folderRelPath].members.includes(memberName)) {
                    folderMap[folderRelPath].members.push(memberName);
                }
            });

            if (Object.keys(folderMap).length > 0) {
                const cfg = buildConfigFromMap(folderMap);
                try { sessionStorage.setItem(CACHE_KEY, JSON.stringify(cfg)); } catch (e) {}
                return cfg;
            }
        }
        return getFallbackConfig();
    }

    function renderSharedSubMenu(seriesConfig, options = {}) {
        mountGlobalDrawer();
        const subMenu = document.getElementById('subMenu');
        if (!subMenu) return;

        const keys = Object.keys(seriesConfig);
        const isBoxPage = typeof window.selectSeries === 'function';

        const subToggleSpan = document.querySelector('#blindboxSubToggle > span:first-child');
        if (subToggleSpan) {
            subToggleSpan.innerHTML = `🎁 驚喜盲盒 <span style="font-size:.75rem;background:#ffeef1;color:#c76272;padding:2px 8px;border-radius:10px;margin-left:4px">共 ${keys.length} 組</span>`;
        }

        let searchHtml = '';
        if (keys.length > 8) {
            searchHtml = `<li style="padding:10px 14px 10px 30px;background:#fff5f7;border-bottom:1px dashed #f2bec7;position:sticky;top:0;z-index:2">
                <input type="text" id="seriesSearchInput" placeholder="🔍 輸入關鍵字搜尋 (${keys.length}組)..." 
                    style="width:100%;padding:7px 12px;border-radius:14px;border:1.5px solid #f0a8b4;font-size:.85rem;color:#5a4649;outline:none;background:#fff"
                    oninput="window.HuajianMenu.filterMenu(this.value)">
            </li>`;
        }

        let itemsHtml = '';
        keys.forEach(key => {
            const cfg = seriesConfig[key];
            const label = cfg.displayFolder || cfg.folder;
            const newTagHtml = cfg.isNew ? `<span class="menu-new-badge">NEW</span>` : '';
            const clickAttr = isBoxPage
                ? `onclick="goBox(event, '${key.replace(/'/g, "\'")}')"`
                : '';
            itemsHtml += `<li class="series-menu-item" data-label="${label.toLowerCase()}">
                <a href="box.html?job=${encodeURIComponent(label)}" data-series="${key}" ${clickAttr}>
                    <span style="display:inline-flex;align-items:center;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${label}${newTagHtml}</span>
                    <span class="arrow">&gt;</span>
                </a>
            </li>`;
        });

        subMenu.innerHTML = searchHtml + itemsHtml;
        if (options.onRendered) options.onRendered(seriesConfig);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', mountGlobalDrawer);
    } else {
        mountGlobalDrawer();
    }

    window.HuajianMenu = {
        mountGlobalDrawer,
        fetchRepoTree,
        fetchAllSeries,
        renderSharedSubMenu,
        extractShortSeriesName,
        filterMenu: function(keyword) {
            const q = (keyword || '').trim().toLowerCase();
            document.querySelectorAll('#subMenu .series-menu-item').forEach(li => {
                const text = li.dataset.label || '';
                li.style.display = (!q || text.includes(q)) ? '' : 'none';
            });
        }
    };
})();
