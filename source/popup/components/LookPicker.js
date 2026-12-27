import Icon from './Icon.js';
const html = arg => arg.join('');

export const LOOKS = [
  { name: 'Black', background: '#020202', text: '#e4e4e4', accent: '#c4c4c4' },
  { name: 'Midnight', background: '#0b1020', text: '#dfe6ff', accent: '#8fb0ff' },
  { name: 'Plum', background: '#1a1220', text: '#f3e6f7', accent: '#f2a0e6' },
  { name: 'Forest', background: '#0d1512', text: '#e0efe6', accent: '#8fd3a8' },
  { name: 'Cocoa', background: '#1a1310', text: '#f3e7dc', accent: '#f0b07a' },
  { name: 'Lilac', background: '#f7f3fa', text: '#2a2233', accent: '#8a4fbf' }
];

export const isSameLook = (a, b) => ['background', 'text', 'accent'].every(name => a[name] == b[name]);

export default {
  template: html`
    <div class="looks">
      <div v-for="look of [...looks, ...own]" :class="{ own: own.includes(look) }">
        <button
          class="pick"
          :aria-pressed="String(isSameLook(look, theme))"
          :style="{ '--look-background': look.background, '--look-text': look.text, '--look-accent': look.accent }"
          @click="pick(look)"
        >
          <span class="look"><i></i><i></i><i></i><b></b></span>
          {{ look.name }}
        </button>
        <button
          v-if="own.includes(look)"
          class="remove"
          title="Delete"
          :aria-label="'Delete ' + look.name"
          @click="$emit('remove', look)"
        ><icon name="close" /></button>
      </div>
    </div>
  `,
  components: { Icon },
  props: {
    theme: Object,
    own: { type: Array, default: () => [] }
  },
  data: () => ({ looks: LOOKS }),
  methods: {
    isSameLook,
    pick({ name, ...colors }) {
      this.$emit('pick', colors);
    }
  }
}
