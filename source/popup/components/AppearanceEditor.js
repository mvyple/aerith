const html = arg => arg.join('');

const DEFAULTS = { background: '#020202', text: '#e4e4e4', accent: '#c4c4c4', dim: 60 };
const COLORS = ['background', 'text', 'accent'];
const MAX_SIZE = [1920, 1080];

async function readImage(file) {
  let image = await createImageBitmap(file);
  let scale = Math.min(1, Math.max(MAX_SIZE[0] / image.width, MAX_SIZE[1] / image.height));
  let canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/webp', 0.85);
}

export default {
  template: html`
    <div v-if="theme">
      <label class="appearance" v-for="name of colors" :key="name">
        <span>{{ name }}</span>
        <input type="color" v-model="theme[name]" @input="preview" @change="save">
      </label>
      <div class="appearance">
        <span>Background image</span>
        <button @click="pick">{{ image ? 'Change' : 'Choose' }}</button>
        <button class="danger" v-if="image" @click="removeImage">Remove</button>
      </div>
      <label class="appearance" v-if="image">
        <span>Dim image</span>
        <input type="range" min="0" max="100" v-model.number="theme.dim" @input="preview" @change="save">
      </label>
      <div class="appearance">
        <span>Theme code</span>
        <input type="text" ref="code" :value="code" @input="useCode" @blur="$event.target.value = code" spellcheck="false" aria-label="Theme code">
        <button @click="copy">{{ copied ? 'Copied' : 'Copy' }}</button>
      </div>
      <div class="control-group" v-if="isChanged">
        <button class="danger" @click="reset">Reset appearance</button>
      </div>
    </div>
  `,
  data: () => ({
    colors: COLORS,
    theme: null,
    image: null,
    copied: false
  }),
  computed: {
    code() {
      return ['aerith', ...COLORS.map(name => this.theme[name].slice(1))].join('-');
    },
    isChanged() {
      return !!this.image || COLORS.some(name => this.theme[name] != DEFAULTS[name]);
    }
  },
  async mounted() {
    let { uiTheme, uiBackground } = await browser.storage.local.get(['uiTheme', 'uiBackground']);
    this.image = uiBackground || null;
    this.theme = { ...DEFAULTS, ...uiTheme };
  },
  methods: {
    preview() {
      browser.aerith.applyAppearance({ ...this.theme }, this.image);
    },
    async save() {
      this.preview();
      await browser.storage.local.set({ uiTheme: { ...this.theme } });
    },
    useCode({ target }) {
      let match = /aerith-([0-9a-f]{6})-([0-9a-f]{6})-([0-9a-f]{6})(?![0-9a-z])/i.exec(target.value);
      if (!match) return;
      COLORS.forEach((name, index) => { this.theme[name] = '#' + match[index + 1].toLowerCase(); });
      this.save();
    },
    copy() {
      this.$refs.code.select();
      document.execCommand('copy');
      this.copied = true;
      setTimeout(() => { this.copied = false; }, 1500);
    },
    pick() {
      let input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.addEventListener('change', async () => {
        let file = input.files[0];
        if (!file) return;
        try {
          this.image = await readImage(file);
        } catch(ex) {
          console.error(ex);
          alert(`${file.name} couldn't be read`);
          return;
        }
        await browser.storage.local.set({ uiBackground: this.image });
        await this.save();
      });
      input.click();
    },
    async removeImage() {
      this.image = null;
      this.preview();
      await browser.storage.local.remove('uiBackground');
    },
    async reset() {
      let keys = this.image ? ['uiTheme', 'uiBackground'] : ['uiTheme'];
      this.theme = { ...DEFAULTS };
      this.image = null;
      browser.aerith.applyAppearance(null, null);
      await browser.storage.local.remove(keys);
    }
  }
}
