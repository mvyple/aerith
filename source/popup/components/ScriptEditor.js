import OptionToggle from './OptionToggle.js'
const html = arg => arg.join(''); // NOOP, for editor integration.

export default {
  template: html`
    <div>
      <option-toggle inline storageKey="enableCustomJs">
        <span title="Injects custom JS into TETR.IO">
          Enable custom JS
        </span>
      </option-toggle>
      <option-toggle inline storageKey="enableCustomJs" mode="show">
        <button @click="editing = true" :disabled="editing">Edit</button>
        <textarea name="js" v-model="js" cols="44" rows="5" spellcheck="false" v-if="editing" />
        <br>
        <button @click="save" v-if="editing">Save</button>
      </option-toggle>
    </div>
  `,
  components: { OptionToggle },
  mounted() {
    browser.storage.local.get('customJs').then(({ customJs }) => {
      this.js = customJs ?? '';
    });
  },
  data: () => ({
    editing: false,
    js: ""
  }),
  methods: {
    save() {
      browser.storage.local.set({
        customJs: this.js
      });
      this.editing = false;
    }
  }
}
