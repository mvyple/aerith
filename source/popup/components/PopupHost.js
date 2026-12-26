import Icon from './Icon.js';
const html = arg => arg.join('');

const PANELS_ROOT = 'tetrio-plus-internal://source/panels/';
const EDITORS = /\/(sfxcomposer|musiceditor|musicgrapheditor|touchcontroleditor|mapeditor|settingsImportExport)\//;

export default {
  template: html`
    <transition-group tag="div" name="popup" class="popup-host">
      <div
        v-for="panel of panels"
        :key="'panel-' + panel.id"
        class="popup-dim"
        @pointerdown.self="panel.isEditor || close(panel)"
      >
        <section
          class="popup"
          role="dialog"
          aria-modal="true"
          :aria-label="panel.title"
          :class="{ full: panel.isEditor }"
          :style="{ width: panel.width + 'px' }"
        >
          <header>
            <h2>{{ panel.title }}</h2>
            <button class="popup-close" aria-label="Close" @click="close(panel)"><icon name="close" /></button>
          </header>
          <iframe ref="frames" :src="panel.url" :style="{ flexBasis: panel.height + 'px' }" :title="panel.title" @load="$event.target.focus()"></iframe>
        </section>
      </div>

      <div v-if="dialog" :key="'dialog-' + dialog.key" class="popup-dim" @pointerdown.self="answer(false)">
        <section class="popup message" role="alertdialog" aria-modal="true" :aria-label="dialog.text">
          <p>{{ dialog.text }}</p>
          <div class="popup-actions">
            <button v-if="dialog.kind == 'confirm'" @click="answer(false)">Cancel</button>
            <button class="primary" ref="ok" @click="answer(true)">OK</button>
          </div>
        </section>
      </div>
    </transition-group>
  `,
  components: { Icon },
  data: () => ({ panels: [], dialogs: [], nextId: 0 }),
  computed: {
    dialog() {
      return this.dialogs[this.dialogs.length - 1];
    }
  },
  watch: {
    dialog(dialog) {
      if (dialog) this.$nextTick(() => this.$refs.ok.focus());
    }
  },
  mounted() {
    // not in data because vue breaks windows
    this.askers = new Map();
    window.addEventListener('message', this.onMessage);
    window.addEventListener('keydown', evt => {
      if (evt.key == 'Escape') this.escape();
    });
    browser.windows.electronOnOpenPanel(({ url, width }) => {
      if (!url.startsWith(PANELS_ROOT)) return;
      this.panels.push({
        id: ++this.nextId,
        url,
        title: '',
        isEditor: EDITORS.test(url),
        width: Math.max(width, 760),
        height: 300
      });
    });
  },
  methods: {
    onMessage({ data, source }) {
      if (data?.dialog) {
        let key = ++this.nextId;
        this.askers.set(key, source);
        this.dialogs.push({ ...data.dialog, key });
      } else if (data?.panelTitle || data?.panelHeight) {
        let index = (this.$refs.frames || []).findIndex(frame => frame.contentWindow == source);
        if (index == -1) return;
        if (data.panelTitle) this.panels[index].title = data.panelTitle.replace(/^TETR\.IO PLUS: /, '');
        else this.panels[index].height = data.panelHeight;
      } else if (data?.switchProfile) {
        this.panels = [];
        this.$emit('switch-profile', data.switchProfile);
      } else if (data?.panelEscape) {
        this.escape();
      }
    },
    answer(value) {
      let { id, key } = this.dialogs.pop();
      this.askers.get(key).postMessage({ dialogAnswer: { id, value } }, '*');
      this.askers.delete(key);
    },
    escape() {
      let panel = this.panels[this.panels.length - 1];
      if (this.dialog) this.answer(false);
      else if (panel && !panel.isEditor) this.close(panel);
    },
    close(panel) {
      this.panels.splice(this.panels.indexOf(panel), 1);
      this.$emit('closed');
    }
  }
}
