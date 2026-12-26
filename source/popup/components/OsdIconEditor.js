import cacheStorage from './SharedCache.js';
const html = arg => arg.join(''); // NOOP, for editor integration.

const KEYS = {
  moveLeft: 'Move left',
  moveRight: 'Move right',
  softDrop: 'Soft drop',
  hardDrop: 'Hard drop',
  rotateCW: 'Rotate clockwise',
  rotateCCW: 'Rotate counterclockwise',
  rotate180: 'Rotate 180',
  hold: 'Hold'
};
const ROWS = [
  ...Object.entries(KEYS).map(([key, label]) => ({ label, slots: [key, key + '_pressed'] })),
  { label: 'Resize handle', slots: ['resize'] }
];
const STORAGE_KEYS = ROWS.flatMap(({ slots }) => slots).map(slot => 'osdIcon_' + slot);
const SLOTS_BY_NAME = new Map(ROWS.flatMap(({ label, slots }) =>
  slots.flatMap(slot => [slot, slot.endsWith('_pressed') ? label + ' pressed' : label].map(name => [simplify(name), slot]))
));
const MAX_BYTES = 600 * 1000;
const MAX_SIDE = 512;

function simplify(name) {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '').replace(/^(osd)?(icon)?/, '');
}

function slotForFile({ name }) {
  return SLOTS_BY_NAME.get(simplify(name.replace(/\.[^.]*$/, '').replace(/\(\d+\)$/, '')));
}

async function readIcon(file) {
  let image = await createImageBitmap(file);
  if (file.size <= MAX_BYTES) {
    return await new Promise((res, rej) => {
      let reader = new FileReader();
      reader.onload = () => res(reader.result);
      reader.onerror = () => rej(reader.error);
      reader.readAsDataURL(file);
    });
  }
  let scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
  let canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/png');
}

export default {
  template: html`
    <div>
      <div class="control-group">
        <button @click="open = !open">{{ open ? 'Hide' : 'Customize' }} OSD icons</button>
        <button v-if="open" @click="pick(slotForFile, true)">Choose multiple</button>
        <button class="danger" v-if="open && hasCustom" @click="reset(storageKeys)">Reset all</button>
      </div>
      <p v-if="open">To choose multiple, name them like moveLeft.png and moveLeft-pressed.png</p>
      <div class="osd-icons" v-if="open">
        <span></span><span>Normal</span><span>Pressed</span>
        <template v-for="{ label, slots } of rows">
          <span class="label">{{ label }}</span>
          <div class="osd-slot" v-for="slot of slots" :key="slot">
            <div class="osd-preview" :class="{ custom: icons[slot], old: isOld }">
              <div :style="previewStyle(slot)">{{ isOld && slot == 'resize' && !icons[slot] ? '🡦' : '' }}</div>
            </div>
            <button @click="pick(() => slot)">Choose</button>
            <button class="danger" v-if="icons[slot]" @click="reset(['osdIcon_' + slot])">Reset</button>
          </div>
        </template>
      </div>
    </div>
  `,
  data: () => ({
    cache: cacheStorage,
    open: false,
    rows: ROWS,
    storageKeys: STORAGE_KEYS,
    icons: {}
  }),
  computed: {
    isOld() {
      return !!this.cache.useOldOSDIcons;
    },
    hasCustom() {
      return Object.values(this.icons).some(icon => icon);
    }
  },
  mounted() {
    this.load();
  },
  methods: {
    async load() {
      let icons = await browser.storage.local.get(STORAGE_KEYS);
      this.icons = Object.fromEntries(
        Object.entries(icons).map(([key, icon]) => [key.replace('osdIcon_', ''), icon])
      );
    },
    previewStyle(slot) {
      let [key, isPressed] = slot.split('_');
      let isInverted = isPressed && !this.icons[slot] && (this.icons[key] || this.isOld);
      let icon = this.icons[slot] || (isPressed && this.icons[key]);
      if (!icon && this.isOld && key != 'resize')
        icon = browser.runtime.getURL(`resources/osd/old/icon-${key}.png`);
      if (!icon && !this.isOld)
        icon = browser.runtime.getURL(`resources/osd/new/${key == 'resize' ? key : 'icon-' + slot.replace('_', '-')}.png`);
      return {
        backgroundImage: icon && `url("${icon}")`,
        backgroundColor: isInverted && this.isOld ? 'black' : '',
        filter: isInverted ? 'invert()' : ''
      };
    },
    slotForFile,
    pick(slotFor, multiple = false) {
      let input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.multiple = multiple;
      input.addEventListener('change', () => this.use([...input.files], slotFor));
      input.click();
    },
    async use(files, slotFor) {
      let icons = {};
      let problems = [];
      for (let file of files) {
        let slot = slotFor(file);
        if (!slot) {
          problems.push(`${file.name} doesn't match a key`);
          continue;
        }
        try {
          icons['osdIcon_' + slot] = await readIcon(file);
        } catch(ex) {
          console.error(ex);
          problems.push(`${file.name} couldn't be read`);
        }
      }
      if (Object.keys(icons).length) {
        await browser.storage.local.set(icons);
        await this.load();
        this.$emit('changed');
      }
      if (problems.length) alert(problems.join('\n'));
    },
    async reset(keys) {
      await browser.storage.local.remove(keys.filter(key => this.icons[key.replace('osdIcon_', '')]));
      await this.load();
      this.$emit('changed');
    }
  }
}
