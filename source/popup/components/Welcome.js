import Icon from './Icon.js';
import LookPicker, { LOOKS } from './LookPicker.js';
import { importPlusData } from '../../library/install.js';
const html = arg => arg.join('');

export default {
  template: html`
    <section class="welcome" :class="{ first: step == 'hello', leaving }" role="dialog" aria-modal="true" aria-label="Welcome to Aerith">
      <img class="welcome-logo" ref="logo" src="aerith-logo.png" alt="Aerith">

      <transition :name="'step-' + direction" mode="out-in" type="transition">
        <div class="welcome-step" :class="'on-' + step" :key="step">
          <h2 v-if="step == 'hello'" @animationend.self="go(1)">Welcome to</h2>
          <template v-if="step == 'import'">
            <h2>Bring your stuff over</h2>
            <p>You've used TETR.IO PLUS on this PC. Aerith can copy your skins, sounds and settings from it. TETR.IO PLUS itself isn't changed.</p>
            <button class="primary" @click="importPlus" :disabled="importing || imported">{{ importLabel }}</button>
            <p class="error" v-if="importError" role="alert">{{ importError }}</p>
          </template>
          <template v-if="step == 'look'">
            <h2>Pick a look</h2>
            <p>You can make your own later in the settings tab.</p>
            <look-picker :theme="theme" @pick="pickLook" />
          </template>
          <template v-if="step == 'tips'">
            <h2>Good to know</h2>
            <ul>
              <li><icon name="library" filled /><span>open the library to install skins directly in the app</span></li>
              <li><icon name="reload" filled /><span>changes take place once you reload tetr.io</span></li>
              <li><icon name="features" filled /><span>if you close the window, use CTRL+T to open it again</span></li>
              <li><icon name="votes" filled /><span>aerith is a fork of tetr.io plus, therefore it's compatible with all tetr.io plus skins. go show UniQMG some love 💗 <a href="https://gitlab.com/UniQMG/tetrio-plus/-/releases">TETR.IO PLUS</a></span></li>
            </ul>
          </template>
        </div>
      </transition>

      <footer v-if="step != 'hello'">
        <button class="skip" @click="leave(null)" :disabled="importing">Skip</button>
        <div class="dots" role="img" :aria-label="'Step ' + (index + 1) + ' of ' + steps.length">
          <i v-for="name of steps" :class="{ active: name == step }"></i>
        </div>
        <div class="welcome-actions">
          <button v-if="index" @click="go(-1)" :disabled="importing">Back</button>
          <button class="primary" @click="next" :disabled="importing">{{ nextLabel }}</button>
        </div>
      </footer>
    </section>
  `,
  components: { Icon, LookPicker },
  data: () => ({
    steps: [...(browser.aerith.hasPlusData() ? ['import'] : []), 'look', 'tips'],
    index: -1,
    direction: 'next',
    theme: LOOKS[0],
    importing: false,
    imported: false,
    importError: '',
    leaving: false
  }),
  computed: {
    step() {
      return this.steps[this.index] || 'hello';
    },
    nextLabel() {
      return this.index == this.steps.length - 1 ? 'Browse the library' : 'Next';
    },
    importLabel() {
      if (this.imported) return 'Copied over';
      return this.importing ? 'Copying…' : 'Copy from TETR.IO PLUS';
    }
  },
  methods: {
    next() {
      if (this.index == this.steps.length - 1) this.leave('library');
      else this.go(1);
    },
    go(change) {
      this.direction = change > 0 ? 'next' : 'back';
      this.index += change;
    },
    async pickLook(colors) {
      this.theme = colors;
      const uiTheme = { ...colors, dim: 60 };
      browser.aerith.applyAppearance(uiTheme, null);
      await browser.storage.local.set({ uiTheme });
    },
    async importPlus() {
      this.importing = true;
      this.importError = '';
      // let the button change first
      await new Promise(res => setTimeout(res, 50));
      try {
        await importPlusData(await browser.aerith.readPlusData());
        this.imported = true;
        this.$emit('imported');
      } catch (ex) {
        console.error(ex);
        this.importError = 'That didn\'t work: ' + (ex.message || ex);
      } finally {
        this.importing = false;
      }
    },
    async leave(tab) {
      if (this.leaving) return;
      this.leaving = true;
      this.$emit('leave', tab);
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const { logo } = this.$refs;
        const from = logo.getBoundingClientRect();
        const to = document.querySelector('.rail h1 img').getBoundingClientRect();
        const x = to.x + to.width / 2 - from.x - from.width / 2;
        const y = to.y + to.height / 2 - from.y - from.height / 2;
        const { transform } = getComputedStyle(logo);
        await logo.animate(
          { transform: [transform, `translate(${x}px, ${y}px) ${transform} scale(${to.width / from.width})`] },
          { duration: 550, easing: 'cubic-bezier(0.5, 0, 0.1, 1)', fill: 'forwards' }
        ).finished;
      }
      this.$emit('done');
    }
  }
}
