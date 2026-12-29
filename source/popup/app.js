import OptionToggle from './components/OptionToggle.js'
import ThemeManager from './components/ThemeManager.js';
import SkinChanger from './components/SkinChanger.js';
import OtherSkinsChanger from './components/OtherSkinsChanger.js';
import SfxManager from './components/SfxManager.js';
import MusicManager from './components/MusicManager.js';
import BackgroundManager from './components/BackgroundManager.js';
import UrlPackLoader from './components/URLPackLoader.js';
import StyleEditor from './components/StyleEditor.js';
import ScriptEditor from './components/ScriptEditor.js';
import OsdIconEditor from './components/OsdIconEditor.js';
import AppearanceEditor from './components/AppearanceEditor.js';
import Icon from './components/Icon.js';
import PopupHost from './components/PopupHost.js';
import ProfileManager from './components/ProfileManager.js';
import SkinLibrary from './components/SkinLibrary.js';
import Welcome from './components/Welcome.js';
import ProblemNotice from './components/ProblemNotice.js';
import { getInstalled, importPlusData, isOutdated } from '../library/install.js';
import { switchTo } from '../library/profiles.js';
import '../shared/drop-handler.js';

const html = arg => arg.join(''); // NOOP, for editor integration.

const TABS = ['skins', 'sounds', 'backgrounds', 'features', 'settings', 'profiles', 'library'];

const app = new Vue({
  template: html`
    <div id="app">
      <nav class="rail" :inert="welcoming">
        <h1><img src="aerith-logo.png" alt="Aerith"></h1>
        <button v-for="name of tabs" :key="name" :class="{ active: tab == name }" @click="tab = name">
          <icon :name="name" :filled="tab == name" />
          {{ name }}
        </button>
        <footer>
          <button v-if="isElectron" @click="reloadGame" title="Changes show up in TETR.IO after reloading it (ctrl-F5)">
            <icon name="reload" />
            Reload game
          </button>
          <div class="version">
            <div>Aerith v{{ aerithVersion }}<span v-if="commit"> ({{ commit }})</span></div>
            <div>TETR.IO PLUS v{{ version }} ({{ plusCommit }})</div>
            <div>TETR.IO PLUS by <span class="author">UniQMG</span></div>
            <a href="https://gitlab.com/UniQMG/tetrio-plus/wikis" @click="openSource($event)">Wiki</a>
            <a href="https://github.com/mvyple/aerith" @click="openSource($event)">Source code</a>
            <span v-if="debugMode">Developer mode</span>
          </div>
        </footer>
      </nav>

      <main ref="main" :class="tab" :inert="welcoming">
      <div class="library-notice sticky" v-if="needsReload" role="status">
        Reload the game to see your changes.
        <button class="primary" @click="reloadGame">Reload game</button>
      </div>
      <skin-library
        ref="library"
        :key="'library-' + switches"
        v-if="libraryOpened"
        v-show="tab == 'library'"
        @busy="onLibraryBusy"
        @changed="needsReload = true"
      />
      <profile-manager v-if="tab == 'profiles'" :library-busy="libraryBusy" @switch-profile="switchProfile" />

      <fieldset class="section" v-if="isElectron && tab == 'settings'">
        <legend>Appearance</legend>
        <appearance-editor />
      </fieldset>

      <fieldset class="section" v-if="isMobileExtensionPopup">
        <legend>Firefox mobile</legend>
        TETR.IO PLUS is currently runing on Firefox mobile in the extension popup.<br>
        All menu-opening buttons will open background tabs, which may make it appear as if they don't work.<br>
        <button @click="openInNewTab()">Open this menu as a regular tab</button> instead to open foreground tabs immediately.
      </fieldset>

      <option-toggle storageKey="tetrioPlusEnabled" mode="hide">
        <fieldset class="section">
          <legend>Aerith disabled</legend>
          Aerith is disabled.<br>
          Enable it in the 'management' section of the settings tab.
        </fieldset>
      </option-toggle>

      <!-- Main customization entries -->
      <option-toggle storageKey="tetrioPlusEnabled" mode="show">
        <fieldset class="section contentPackInfo" v-if="contentPack">
          <legend>Content Pack</legend>
          <div v-if="contentPackIssue" style="max-width: 400px">
            This page is attempting to use a remote content pack, but
            {{ contentPackIssue }}.
          </div>
          <div v-else>
            This page is using a remote content pack.<br>
            <a class="longLink" :href="contentPack">{{ contentPack }}</a><br>
            <button @click="openSettingsIO(contentPack)">Install this pack</button>
            <button @click="clearPack" v-if="isElectron">Stop</button>
          </div>
        </fieldset>

        <fieldset class="section" v-if="tab == 'skins'">
          <legend>Block skins</legend>
          <skin-changer />
        </fieldset>
        <fieldset class="section" v-if="tab == 'skins'">
          <legend>Other skins</legend>
          <other-skins-changer />
        </fieldset>
        <fieldset class="section" v-if="tab == 'sounds'">
          <legend>Sound effects</legend>
          <sfx-manager />
        </fieldset>
        <fieldset class="section" v-if="tab == 'sounds'">
          <legend>Music</legend>
          <music-manager />
        </fieldset>
        <fieldset class="section" v-if="tab == 'backgrounds'">
          <legend>Backgrounds</legend>
          <background-manager />
        </fieldset>
        <fieldset class="section" v-if="tab == 'features'">
          <legend>Custom features</legend>
          <option-toggle storageKey="enableAllSongTweaker">
            <span :title="(
              'Adds a field to the in-game music tweaker that allows you to ' +
              'set the occurance rate for all songs at once.'
            )">
              Enable 'All Songs' in music tweaker
            </span>
          </option-toggle>
          <div class="option-group">
            <option-toggle storageKey="enableCustomMaps">
              <span :title="(
                'Enables using custom maps for singleplayer. Open the editor ' +
                'and set the map string under solo -> custom -> meta.'
              )">
                Enable custom maps
              </span>
            </option-toggle>
            <div>
              <option-toggle inline storageKey="enableTouchControls">
                <span :title="(
                  'Allows you to control the game using touch inputs. Inputs ' +
                  'are mapped to two virtual joysticks on each side of the page. ' +
                  'Left up = harddrop, left down = softdrop, left left = move left ' +
                  'left right = move right. right up = 180 spin, right left = ccw ' +
                  'spin, right right = cw spin, right down = hold.'
                )">
                  Enable touch controls
                </span>
              </option-toggle>
              <option-toggle inline storageKey="enableTouchControls" mode="show">
                <button @click="openTouchEditor">Edit</button>
              </option-toggle>
              <option-toggle storageKey="enableEmoteTab">
                <span :title="(
                  'Shows an emote picker when pressing tab in chat'
                )">
                  Enable emote picker
                </span>
              </option-toggle>
            </div>
            <option-toggle storageKey="enableReplaySaver" @toggled="requestDownloadPermission()">
              <span title="Automatically downloads replays and saves them in \`~/Downloads/tetrio-plus-replays\`">
                Enable replay saver
              </span>
            </option-toggle>
            <option-toggle storageKey="enableOSD">
              <span :title="(
                'Shows what keys are pressed, for streaming or recording. ' +
                'Works on replays too!'
              )">
                Enable key OSD
              </span>
            </option-toggle>
            <option-toggle storageKey="enableOSD" mode="show">
              <option-toggle storageKey="useOldOSDIcons">
                Use old OSD icons
              </option-toggle>
              <osd-icon-editor @changed="needsReload = true" />
            </option-toggle>
          </div>
        </fieldset>
        <fieldset class="section" v-if="tab == 'settings'">
          <legend>Miscellaneous</legend>
          <div class="option-group">
            <url-pack-loader />

            <option-toggle storageKey="watermarkEnabled" mode="trigger" v-if="!debugMode" @trigger="enableDebugMode()"></option-toggle>
            <option-toggle storageKey="watermarkEnabled" v-if="debugMode">
              <span title="Shows a watermark in-game that indicates your usage of TETR.IO PLUS. This is in addition to the sigliatrip marker that the base game displays when it detects modifications.">
                Show extended modded watermark
              </span>
            </option-toggle>
            
            <option-toggle storageKey="bypassBootstrapper">
              <span :title="(
                'Disables integrity checks on the tetrio.js file and loads ' +
                'it directly. Fixes stacktraces but causes issues with ' +
                'game updates applying properly.'
              )">
                Bypass bootstrapper (deprecated)
              </span>
            </option-toggle>

            <option-toggle storageKey="openDevtoolsOnStart" v-if="isElectron">
              <span :title="(
                'Opens the developer tools as soon as the game launches. ' +
                'Works even if you can\\'t open them via hotkey'
              )">
                Open devtools automatically
              </span>
            </option-toggle>

            <option-toggle storageKey="hideTetrioPlusOnStartup" v-if="isElectron">
              <span :title="(
                'Hides this window on startup. You can press ctrl-t to reopen it.'
              )">
                Hide Aerith window on startup
              </span>
            </option-toggle>

            <option-toggle storageKey="forceIPCFetch" v-if="isElectron">
              <span :title="(
                'Makes all HTTP requests from the context of the main TETR.IO window instead of the main electron ' +
                'context.  Can help in some situations where responses are invalid (e.g. otherwise-undetected ' +
                'cloudflare interstitial) or truncated.'
              )">
                Force HTTP fetch over IPC fallback
              </span>
            </option-toggle>

            <option-toggle storageKey="disableSuppressExitPrompt" v-if="isElectron">
              <span title="Aerith by default disables the 'EXIT TETR.IO?' prompt. This option re-enables it.">
                Disable suppression of exit prompt
              </span>
            </option-toggle>
            
            <option-toggle storageKey="blockTitleChanges" v-if="isElectron">
              <span title="Blocks updates that TETR.IO makes to its window title">
                Block window title changes
              </span>
            </option-toggle>

            <div v-if="isElectron">
              <option-toggle storageKey="enableUpdateCheck" @changed="updateCheck()">
                <span title="Tells you when a new version of Aerith is out">
                  Enable update check
                </span>
              </option-toggle>
              <style-editor />
              <script-editor />
              <div class="control-group">
                <button @click="openUserFiles()" title="Opens the folder that custom .css and .js files are loaded from">
                  Open userfiles folder
                </button>
              </div>
            </div>

            <option-toggle
              storageKey="debugBreakTheGame"
              mode="trigger"
              v-if="!debugMode"
              @trigger="enableDebugMode()"
            ></option-toggle>
            <option-toggle storageKey="debugBreakTheGame" v-if="debugMode">
              <span title="Has a minor chance of completely breaking the game 100% of the time">
                Break the game (May break the game)
              </span>
            </option-toggle>

            <div class="control-group" v-if="debugMode">
              <button @click="openStorageTool()" title="Opens storage tool">
                Open arbitrary storage writer tool
              </button>
            </div>
          </div>
        </fieldset>
      </option-toggle>


      <fieldset class="section" v-if="tab == 'settings'">
        <legend>Management</legend>
        <div class="option-group">
          <option-toggle storageKey="tetrioPlusEnabled">
            <span :title="(
              'Toggles ALL FEATURES (that use request rewriting or injected scripts' +
              ', at least) on or off. Great for troubleshooting, but this is NOT ' +
              'AS GOOD AS UNINSTALLING AERITH.'
            )">
              Aerith enabled
            </span>
          </option-toggle>
          <theme-manager v-if="!isElectron" />
          <div class="control-group">
            <button @click="openSettingsIO()" title="Opens the settings manager">
              Manage data / import TPSE
            </button>
            <button @click="openFixes()" title="Opens the quick fixes menu">
              Quick fixes
            </button>
            <button @click="openTemplates()" title="Opens the template list">
              Templates
            </button>
            <button @click="importFromPlus()" v-if="isElectron" title="Copies your skins, sounds and settings over from TETR.IO PLUS">
              Import from TETR.IO PLUS
            </button>
            <button class="danger" @click="uninstall" v-if="isElectron && showUninstallerButton">
              Uninstall
            </button>
          </div>
        </div>
      </fieldset>

      <fieldset class="section" v-if="isElectron && tab == 'settings'">
        <legend>Tweaks</legend>
        <div class="option-group">
          <option-toggle storageKey="windowTitleStatus" v-if="isElectron">
            <span title="Shows rich presence data in the TETR.IO window title.">
              Show status in window title
            </span>
          </option-toggle>
        </div>
      </fieldset>
      </main>
      <div class="notices">
      <problem-notice v-if="isElectron" :version="aerithVersion + (commit ? ' (' + commit + ')' : '')" />
      <div class="update-notice" v-if="update" role="status">
        <icon name="notice" filled />
        <span>{{ updateStatus || 'Aerith ' + update.version + ' is out' }}</span>
        <template v-if="!updateStatus">
          <button @click="installUpdate">Update</button>
          <button class="dismiss" aria-label="Dismiss" @click="update = null"><icon name="close" /></button>
        </template>
      </div>
      <div class="update-notice" v-if="outdated.length" role="status">
        <icon name="notice" filled />
        <span v-if="outdated.length == 1">{{ outdated[0] }} needs an update</span>
        <span v-else>{{ outdated.length }} things you installed need an update</span>
        <button @click="showOutdated">Show</button>
        <button class="dismiss" aria-label="Dismiss" @click="outdated = []"><icon name="close" /></button>
      </div>
      </div>
      <popup-host v-if="isElectron" @closed="refreshTab" @switch-profile="switchProfile" />
      <welcome v-if="welcoming" @imported="needsReload = true" @leave="leaveWelcome" @done="welcoming = false" />
    </div>
  `,
  components: {
    OptionToggle,
    UrlPackLoader,
    ThemeManager,
    SkinChanger,
    OtherSkinsChanger,
    SfxManager,
    MusicManager,
    BackgroundManager,
    StyleEditor,
    ScriptEditor,
    OsdIconEditor,
    AppearanceEditor,
    Icon,
    PopupHost,
    ProfileManager,
    SkinLibrary,
    Welcome,
    ProblemNotice
  },
  data: {
    tabs: TABS,
    tab: TABS.includes(window.name) ? window.name : 'skins',
    welcoming: false,
    libraryOpened: false,
    libraryBusy: false,
    needsReload: false,
    switches: 0,
    outdated: [],
    update: null,
    updateStatus: null,
    debugMode: false,
    contentPack: null,
    allowURLPackLoader: null,
    whitelistedLoaderDomains: null,
    isMobileExtensionPopup: false,
    commit: null
  },
  watch: {
    tab: {
      immediate: true,
      handler(tab) {
        window.name = tab;
        if (tab == 'library') {
          this.libraryOpened = true;
          this.$refs.library?.refresh();
        }
        if (this.$refs.main) this.$nextTick(this.animateTab);
      }
    }
  },
  computed: {
    isElectron() {
      return !!browser.electron;
    },
    showUninstallerButton() {
      return this.isElectron && browser.runtime.getManifest().browser_specific_settings.desktop_client.show_uninstaller_button;
    },
    aerithVersion() {
      return browser.runtime.getManifest().aerith_version;
    },
    plusCommit() {
      return browser.runtime.getManifest().tetrio_plus_commit;
    },
    version() {
      return browser.runtime.getManifest().version;
    },
    contentPackIssue() {
      if (!this.allowURLPackLoader)
        return 'remote pack loading by URL is not enabled';

      let url = new URL(this.contentPack);
      if (this.whitelistedLoaderDomains.indexOf(url.origin) == -1)
        return 'the domain (' + url.origin + ') isn\'t whitelisted';

      return null;
    }
  },
  async mounted() {
    if (await this.isMobileBrowser() && await this.isExtensionPopup()) {
      this.isMobileExtensionPopup = true;
    }

    let prefix = this.isElectron ? 'tetrio-plus-internal://resources/' : '../../../resources/';

    function fetchCommitFile(file) {
      return fetch(prefix + file)
        .then(res => res.text())
        .then(text => text.split('\n').filter(line => !line.startsWith('#')).join('').trim())
        .catch(ex => null)
    }
    const commit = await fetchCommitFile('ci-commit');
    this.commit = commit == this.plusCommit ? null : commit;

    let str = '';
    window.addEventListener('keydown', evt => {
      str = (str + evt.key).slice(-5);
      if (str == 'debug')
        this.enableDebugMode();
    });

    if (browser.tabs.query) {
      browser.tabs.query({
        active: true,
        windowId: browser.windows?.WINDOW_ID_CURRENT
      }).then(tabs => {
        let port = browser.runtime.connect({ name: 'info-channel' });
        port.postMessage({ type: 'getUrlFromTab', tabId: tabs[0].id });
        port.onMessage.addListener(msg => {
          this.refreshContentPackInfo();
          if (msg.type != 'getUrlFromTabResult') return;
          let { useContentPack } = new URL(msg.url)
            .search
            .slice(1)
            .split('&')
            .map(e => e.split('='))
            .reduce((obj, [key, value]) => {
              obj[key] = value;
              return obj;
            }, {});
          if (!useContentPack) return;
          this.contentPack = decodeURIComponent(useContentPack);
        });
      })
    } else {
      // Use this syntax to avoid making the mdn verifier angery.
      // This is never called on firefox.
      let foo = browser.tabs;
      foo.electronOnMainNavigate(url => {
        this.needsReload = false;
        this.refreshContentPackInfo();
        let match = /\?useContentPack=([^&]+)/.exec(url);
        if (!match) {
          this.contentPack = null;
          return;
        }
        this.contentPack = decodeURIComponent(match[1]);
      })
    }
    this.updateCheck();
    if (this.isElectron) this.checkInstalled();
  },
  methods: {
    async checkFirstTime() {
      if (!this.isElectron) return;
      let { enableUpdateCheck } = await browser.storage.local.get('enableUpdateCheck');
      this.welcoming = enableUpdateCheck == null;
    },
    leaveWelcome(tab) {
      if (tab) this.tab = tab;
      else this.refreshTab();
    },
    async refreshTab() {
      browser.aerith?.applyAppearance();
      let tab = this.tab;
      this.tab = null;
      await this.$nextTick();
      this.tab = tab;
    },
    async checkInstalled() {
      try {
        let installed = Object.values(await getInstalled());
        let library = installed.length ? await browser.aerith.fetchIndex() : [];
        this.outdated = installed.filter(entry => isOutdated(entry, library)).map(entry => entry.name);
      } catch(ex) {
        console.warn('Failed to check for library updates', ex);
      }
    },
    async showOutdated() {
      this.tab = 'library';
      await this.$nextTick();
      this.$refs.library.filter = 'installed';
      this.$refs.library.load();
    },
    onLibraryBusy(busy) {
      this.libraryBusy = busy;
      if (!busy && this.outdated.length) this.checkInstalled();
    },
    async switchProfile(id) {
      if (this.libraryBusy) {
        alert('Something is still being installed from the library. Switch in the profiles tab once it\'s done.');
        return;
      }
      await switchTo(id);
      this.needsReload = true;
      this.switches++;
      this.checkInstalled();
      await this.refreshTab();
    },
    animateTab() {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      for (let child of this.$refs.main.children)
        child.animate(
          { opacity: [0, 1], transform: ['translateY(8px)', 'none'] },
          { duration: 200, easing: 'cubic-bezier(0.34, 0.8, 0.34, 1)' }
        );
    },
    openUserFiles() {
      browser.aerith.openUserFiles();
    },
    reloadGame() {
      this.needsReload = false;
      browser.tabs.electronReloadGame();
    },
    async isMobileBrowser() {
      let { name } = await browser.runtime.getBrowserInfo();
      return name == 'Fennec';
    },
    async isExtensionPopup() {
      return await browser.tabs.getCurrent() == null;
    },
    async requestDownloadPermission() {
      if (!await browser.permissions.request({ permissions: ['downloads'] })) {
        await browser.storage.local.set({ enableReplaySaver: false });
        alert('Downloads permission not granted, replay saver disabled.');
      }
    },
    openInNewTab() {
      browser.tabs.create({ url: window.location.href, active: true });
      window.close();
    },
    openInBrowser(url) {
      window.openInBrowser(url)
    },
    refreshContentPackInfo() {
      browser.storage.local.get([
        'allowURLPackLoader',
        'whitelistedLoaderDomains'
      ]).then(cfg => {
        this.allowURLPackLoader = cfg.allowURLPackLoader;
        this.whitelistedLoaderDomains = cfg.whitelistedLoaderDomains || "";
      });
    },
    clearPack() {
      // Use this syntax to avoid making the mdn verifier angery.
      // This is never called on firefox.
      let foo = browser.tabs;
      foo.electronClearPack();
    },
    enableDebugMode() {
      console.log("Enabled debug mode")
      this.debugMode = true;
    },
    async openPanel(url, width=600, height=520) {
      if (await this.isMobileBrowser()) {
        browser.tabs.create({
          url: browser.extension.getURL(url),
          active: true
        });
      } else {
        browser.windows.create({
          type: 'detached_panel',
          url: browser.extension.getURL(url),
          width: width,
          height: height
        });
      }
    },
    async openSettingsIO(installUrl) {
      let url = 'source/panels/settingsImportExport/index.html';
      if (installUrl) url += '?install=' + encodeURIComponent(installUrl);
      await this.openPanel(url);
    },
    async openFixes() {
      await this.openPanel('source/panels/fixes/index.html', 1200, 720);
    },
    async openTemplates() {
      await this.openPanel('source/panels/templates/index.html', 600, 170);
    },
    async importFromPlus() {
      try {
        let data = await browser.aerith.readPlusData();
        if (!data || !Object.keys(data).length) {
          alert('No TETR.IO PLUS data found on this PC.');
          return;
        }
        if (!await confirm(
          'Copy your skins, sounds and settings over from TETR.IO PLUS? ' +
          'They\'ll replace the ones you have in Aerith. TETR.IO PLUS itself isn\'t changed.'
        )) return;
        await importPlusData(data);
        await alert('Imported from TETR.IO PLUS. Hard refresh (ctrl-F5) TETR.IO to see it.');
        window.location.reload();
      } catch(ex) {
        console.error(ex);
        alert('Failed to import from TETR.IO PLUS: ' + ex);
      }
    },
    openTouchEditor() {
      browser.tabs.create({
        url: browser.extension.getURL(
          'source/panels/touchcontroleditor/index.html'
        ),
        active: true
      });
    },
    openStorageTool() {
      browser.tabs.create({
        url: browser.extension.getURL(
          'source/panels/storagetool/index.html'
        ),
        active: true
      });
    },
    openSource(evt) {
      if (this.isElectron) {
        evt.preventDefault();
        openInBrowser(evt.target.href);
      }
    },
    uninstall() {
      browser.management.uninstallSelf().catch(ex => {
        alert(ex.toString());
      });
    },
    async updateCheck() {
      if (!this.isElectron) return;
      let { enableUpdateCheck } = await browser.storage.local.get('enableUpdateCheck');
      if (enableUpdateCheck == null) {
        enableUpdateCheck = true;
        await browser.storage.local.set({ enableUpdateCheck });
      }
      try {
        this.update = enableUpdateCheck ? await browser.aerith.findUpdate() : null;
      } catch(ex) {
        console.warn('Failed to check for updates', ex);
      }
    },
    async installUpdate() {
      let { version, notes } = this.update;
      let text = [`Update to Aerith ${version}? This restarts the game.`, notes.trim().slice(0, 1500)];
      if (!await confirm(text.filter(part => part).join('\n\n'))) return;
      try {
        this.updateStatus = 'Downloading…';
        await browser.aerith.installUpdate(status => { this.updateStatus = status; });
      } catch(ex) {
        console.error(ex);
        this.updateStatus = null;
        alert('The update failed: ' + ex.message.replace(/^.*?Error: /, ''));
      }
    }
  }
});

app.$mount('#app');
app.checkFirstTime().then(() => window.finishSplash?.());
