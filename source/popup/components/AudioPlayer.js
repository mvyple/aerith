import Icon from './Icon.js';
const html = arg => arg.join('');

export default {
  template: html`
    <div class="audio-player">
      <audio
        ref="audio"
        :src="src"
        @loadedmetadata="duration = $event.target.duration"
        @timeupdate="time = $event.target.currentTime"
        @play="playing = true"
        @pause="playing = false"
      ></audio>
      <button class="primary" :aria-label="playing ? 'Pause' : 'Play'" @click="toggle">
        <icon :name="playing ? 'pause' : 'play'" filled />
      </button>
      <span class="time">{{ format(time) }}</span>
      <input
        type="range"
        min="0"
        step="0.1"
        aria-label="Position"
        :max="duration"
        :value="time"
        :style="{ '--progress': (duration ? time / duration * 100 : 0) + '%' }"
        @input="$refs.audio.currentTime = $event.target.value"
      >
      <span class="time">{{ format(duration) }}</span>
    </div>
  `,
  components: { Icon },
  props: ['src'],
  data: () => ({ playing: false, time: 0, duration: 0 }),
  methods: {
    toggle() {
      if (this.playing) this.$refs.audio.pause();
      else this.$refs.audio.play();
    },
    format(seconds) {
      return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
    }
  }
}
