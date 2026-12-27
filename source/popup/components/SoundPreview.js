import Icon from './Icon.js';
import unpack, { basename, extension, readText } from '../../library/unpack.js';
const html = arg => arg.join('');

const VOLUME = 0.5;

async function readSounds(name, bytes) {
  const files = await unpack([{ name, bytes }]);
  const sounds = files
    .filter(file => file.type.startsWith('audio/'))
    .map(file => ({ name: basename(file.name), src: file.data }));
  for (const file of files.filter(file => extension(file.name) == 'tpse')) {
    const { customSounds, customSoundAtlas } = JSON.parse(readText(file));
    if (!/^data:audio\//.test(customSounds)) continue;
    for (const [name, [start, length]] of Object.entries(customSoundAtlas || {}))
      sounds.push({ name, src: customSounds, start: start / 1000, length });
  }
  return sounds.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
}

export default {
  template: html`
    <div class="popup-dim" @pointerdown.self="$emit('close')">
      <section class="popup sounds" role="dialog" aria-modal="true" :aria-label="item.name">
        <header>
          <h2>{{ item.name }}</h2>
          <button class="popup-close" ref="close" aria-label="Close" @click="$emit('close')"><icon name="close" /></button>
        </header>
        <p v-if="!sounds">{{ status }}</p>
        <p v-else-if="!sounds.length">No sounds found in this pack.</p>
        <div v-else class="sound-list">
          <button v-for="sound of sounds" :class="{ primary: playing == sound }" @click="play(sound)">
            <icon name="play" filled />{{ sound.name }}
          </button>
        </div>
      </section>
    </div>
  `,
  components: { Icon },
  props: { item: Object, download: Function },
  data: () => ({ sounds: null, status: 'Downloading…', playing: null }),
  async mounted() {
    this.audio = new Audio();
    this.audio.volume = VOLUME;
    this.audio.addEventListener('ended', this.stop);
    window.addEventListener('keydown', this.onKey);
    this.$refs.close.focus();
    try {
      const bytes = await this.download(this.item, status => { this.status = status; });
      this.status = 'Unpacking…';
      this.sounds = Object.freeze(await readSounds(this.item.file.name, bytes));
    } catch (ex) {
      console.error(ex);
      this.status = ex.message || String(ex);
    }
  },
  beforeDestroy() {
    this.stop();
    window.removeEventListener('keydown', this.onKey);
  },
  methods: {
    onKey(evt) {
      if (evt.key == 'Escape') this.$emit('close');
    },
    stop() {
      clearTimeout(this.timeout);
      this.audio.pause();
      this.playing = null;
    },
    async play(sound) {
      this.stop();
      this.playing = sound;
      if (this.audio.src != sound.src) this.audio.src = sound.src;
      this.audio.currentTime = sound.start || 0;
      try {
        await this.audio.play();
      } catch (ex) {
        if (ex.name == 'AbortError') return;
        console.error(ex);
        this.stop();
        return;
      }
      if (sound.length && this.playing == sound) this.timeout = setTimeout(this.stop, sound.length);
    }
  }
}
