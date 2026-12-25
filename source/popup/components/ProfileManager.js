import { Staging } from '../../library/install.js';
import { unusedName } from '../../library/profiles.js';
const html = arg => arg.join('');

export default {
  template: html`
    <div>
      <fieldset>
        <legend>Profiles</legend>
        <p>Save current skins to a profile for easy switching</p>
        <div class="profile" v-for="profile of profiles" :key="profile.id" :class="{ active: profile.active }">
          <form v-if="renaming == profile.id" @submit.prevent="rename(profile)">
            <input type="text" ref="name" v-model="newName" maxlength="40" aria-label="Profile name" @keydown.esc.stop="renaming = null">
            <button class="primary" :disabled="!newName.trim()">Save</button>
          </form>
          <template v-else>
            <span class="name">{{ profile.name }}</span>
            <span class="chip" v-if="profile.active">In use</span>
            <button v-else class="primary" @click="$emit('switch-profile', profile.id)" :disabled="blocked">Switch</button>
            <button @click="startRenaming(profile)" :disabled="blocked">Rename</button>
            <button class="danger" v-if="!profile.active && !profile.isDefault" @click="remove(profile)" :disabled="blocked">Delete</button>
          </template>
        </div>
        <div class="control-group">
          <button @click="copyCurrent" :disabled="blocked">Copy current profile</button>
          <button @click="createEmpty" :disabled="blocked">New empty profile</button>
        </div>
        <p v-if="status" role="status">{{ status }}</p>
      </fieldset>
    </div>
  `,
  props: { libraryBusy: Boolean },
  data: () => ({
    profiles: browser.aerith.profiles.list(),
    renaming: null,
    newName: '',
    status: ''
  }),
  computed: {
    // installs would end up in the wrong profile
    blocked() {
      return this.libraryBusy || !!this.status;
    }
  },
  methods: {
    refresh() {
      this.profiles = browser.aerith.profiles.list();
    },
    async run(status, action) {
      this.status = status;
      // let the status show up first
      await new Promise(res => setTimeout(res, 50));
      try {
        return await action();
      } catch (ex) {
        console.error(ex);
        alert(ex.message || ex);
      } finally {
        this.status = '';
        this.refresh();
      }
    },
    async startRenaming({ id, name }) {
      this.renaming = id;
      this.newName = name;
      await this.$nextTick();
      this.$refs.name[0].select();
    },
    rename({ id }) {
      browser.aerith.profiles.rename(id, this.newName.trim());
      this.renaming = null;
      this.refresh();
    },
    async create(action) {
      const id = await this.run('Creating the profile…', action);
      const profile = this.profiles.find(profile => profile.id == id);
      if (profile) this.startRenaming(profile);
    },
    copyCurrent() {
      return this.create(() => browser.aerith.profiles.copyCurrent(unusedName('New profile')));
    },
    createEmpty() {
      return this.create(async () => {
        const staging = new Staging();
        await window.migrate(staging);
        return browser.aerith.profiles.create(unusedName('New profile'), staging.values);
      });
    },
    async remove({ id, name }) {
      if (!await confirm(`Delete "${name}" and everything in it? This can't be undone.`)) return;
      await this.run('Deleting…', () => browser.aerith.profiles.remove(id));
    }
  }
}
