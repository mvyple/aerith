import Icon from './Icon.js';
const html = arg => arg.join('');

const FEATURES = {
  'Tetrio.js Music': 'custom music',
  'Music Request': 'custom music',
  'Music graph hooks': 'the music graph',
  'Sfx Request': 'custom sounds',
  'Tetrio.js BG': 'custom backgrounds',
  'Tetrio.js Animated BG': 'custom backgrounds',
  'Bg Request': 'custom backgrounds',
  'OSD hooks': 'key OSD',
  'Emote tabbing hooks': 'the emote picker',
  'Touch control hooks': 'touch controls',
  'Advanced skin loader': 'animated skins',
  'UHD/HD forcer': 'your block skin',
  'Scale mode forcer': 'nearest-neighbor scaling',
  'Winter compat': 'the winter skin patch'
};

export default {
  template: html`
    <div class="update-notice" v-if="problems.length" role="alert">
      <icon name="notice" filled />
      <span>{{ text }}</span>
      <button @click="copy">{{ copied ? 'Copied' : 'Copy error' }}</button>
      <button class="dismiss" aria-label="Dismiss" @click="problems = []"><icon name="close" /></button>
    </div>
  `,
  components: { Icon },
  props: { version: String },
  data: () => ({ problems: [], copied: false }),
  computed: {
    text() {
      let skipped = new Set(this.problems
        .filter(({ source }) => !source.startsWith('https:'))
        .map(({ source }) => FEATURES[source] || source)
      );
      if (!skipped.size) return 'Part of TETR.IO couldn\'t be downloaded';
      return `TETR.IO loaded without ${[...skipped].join(', ')} because of an error`;
    }
  },
  mounted() {
    browser.aerith.onProblems(problems => {
      this.problems = problems;
      this.copied = false;
    });
  },
  methods: {
    copy() {
      let text = document.createElement('textarea');
      text.value = [
        `Aerith v${this.version}`,
        ...this.problems.map(({ source, details }) => `${source}\n${details}`)
      ].join('\n\n');
      document.body.append(text);
      text.select();
      document.execCommand('copy');
      text.remove();
      this.copied = true;
    }
  }
}
