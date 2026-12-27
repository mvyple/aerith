import Icon from './Icon.js';
import SoundPreview from './SoundPreview.js';
import { prepare, commit, uninstall, getInstalled } from '../../library/install.js';
const html = arg => arg.join('');

const TYPES = [
  { id: 'all', label: 'All' },
  { id: 'skin', label: 'Mino skins' },
  { id: 'sfx', label: 'Sounds' },
  { id: 'font', label: 'Fonts' },
  { id: 'theme', label: 'Themes' },
  { id: 'other', label: 'Other' },
  { id: 'installed', label: 'Installed' },
  { id: 'favorites', label: 'Favorites' }
];
const SORTS = {
  votes: (a, b) => (b.votes || 0) - (a.votes || 0) || SORTS.newest(a, b),
  downloads: (a, b) => (b.downloads || 0) - (a.downloads || 0) || SORTS.newest(a, b),
  newest: (a, b) => (b.uploaded || 0) - (a.uploaded || 0),
  updated: (a, b) => (b.updated || 0) - (a.updated || 0),
  name: (a, b) => a.name.localeCompare(b.name),
  author: (a, b) => a.author.localeCompare(b.author) || a.name.localeCompare(b.name)
};
const FAVORITES_KEY = 'aerithFavorites';

export default {
  template: html`
    <div class="library">
      <div class="library-controls">
        <input type="search" v-model="search" placeholder="search by name or author" aria-label="Search the library">
        <select v-model="sort" aria-label="Sort by">
          <option v-for="name of sorts" :value="name">{{ name }}</option>
        </select>
        <div class="library-filters">
          <button
            v-for="type of types"
            :key="type.id"
            :class="{ active: filter == type.id }"
            @click="filter = type.id"
          >{{ type.label }}</button>
        </div>
      </div>

      <div class="library-notice" v-if="loadError">
        {{ loadError }}
        <button @click="load">Try again</button>
      </div>
      <p v-else-if="!items">Loading the library…</p>
      <p v-else-if="!shown.length">{{ emptyMessage }}</p>

      <div class="library-grid">
        <div
          v-for="item of shown"
          :key="item.id"
          class="library-card"
          :class="[item.type, { installed: installed[item.id] }]"
        >
          <img v-if="item.preview" class="preview" loading="lazy" :src="item.preview.url" :alt="item.name + ' preview'">
          <div v-else class="preview"></div>
          <button
            class="favorite"
            :class="{ active: favorites.includes(item.id) }"
            :aria-pressed="String(favorites.includes(item.id))"
            :aria-label="'Favorite ' + item.name"
            title="Favorite"
            @click="toggleFavorite(item)"
          ><icon name="favorite" :filled="favorites.includes(item.id)" /></button>
          <div class="name">{{ item.name }}</div>
          <div class="details">
            <span class="author">by {{ item.author }}</span>
            <template v-if="item.file.url">
              <span class="count" title="Votes" :aria-label="item.votes + ' votes'"><icon name="votes" filled />{{ item.votes }}</span>
              <span class="count downloads" title="Downloads" :aria-label="item.downloads + ' downloads'"><icon name="downloads" />{{ item.downloads }}</span>
            </template>
          </div>
          <div class="description" v-if="item.description" :title="item.description">{{ item.description }}</div>

          <template v-if="asking && asking.item.id == item.id">
            <div class="question" v-if="asking.prepared.hasScript">
              This theme includes custom code, so only install it if you trust {{ item.author }}.
            </div>
            <div class="question" v-if="asking.prepared.replacesOwn">
              This replaces something you added yourself.
            </div>
            <div class="actions">
              <button @click="finish(asking.item, asking.prepared)">Install anyway</button>
              <button @click="asking = null">Cancel</button>
            </div>
          </template>
          <template v-else>
            <div class="error" v-if="errors[item.id]" role="alert">{{ errors[item.id] }}</div>
            <div class="actions">
              <button v-if="busy == item.id" disabled>{{ status }}</button>
              <template v-else-if="installed[item.id]">
                <button v-if="hasUpdate(item)" @click="install(item)" :disabled="!!busy">Update</button>
                <button @click="remove(item)" :disabled="!!busy">Remove</button>
              </template>
              <button v-else class="primary" @click="install(item)" :disabled="!!busy">Install</button>
              <button v-if="item.type == 'sfx' && item.file.url" @click="listening = item">Preview</button>
            </div>
          </template>
        </div>
      </div>

      <transition name="popup">
        <sound-preview v-if="listening" :key="listening.id" :item="listening" :download="download" @close="listening = null" />
      </transition>
    </div>
  `,
  components: { Icon, SoundPreview },
  data: () => ({
    types: TYPES,
    sorts: Object.keys(SORTS),
    sort: 'newest',
    favorites: [],
    items: null,
    installed: {},
    filter: 'all',
    search: '',
    loadError: null,
    errors: {},
    busy: null,
    status: '',
    asking: null,
    listening: null
  }),
  computed: {
    known() {
      const items = this.items || [];
      const ids = new Set(items.map(item => item.id));
      return [...Object.values(this.installed).filter(entry => !ids.has(entry.id)), ...items];
    },
    shown() {
      const search = this.search.trim().toLowerCase();
      return this.known
        .filter(item =>
          this.matchesFilter(item) &&
          (!search || `${item.name} ${item.author}`.toLowerCase().includes(search))
        )
        .sort((a, b) =>
          (this.filter == 'installed' && this.hasUpdate(b) - this.hasUpdate(a)) || SORTS[this.sort](a, b)
        );
    },
    emptyMessage() {
      if (this.search.trim()) return 'Nothing matches that search.';
      if (this.filter == 'installed') return 'Nothing installed from the library yet.';
      if (this.filter == 'favorites') return 'No favorites yet. Use the bookmark on something to add it.';
      return 'Nothing here yet.';
    }
  },
  watch: {
    busy(busy) {
      this.$emit('busy', !!busy);
    }
  },
  async mounted() {
    await this.refresh();
    await this.load();
  },
  methods: {
    async refresh() {
      const favorites = (await browser.storage.local.get(FAVORITES_KEY))[FAVORITES_KEY];
      const installed = await getInstalled();
      if (this.busy) return;
      this.favorites = favorites || [];
      this.installed = installed;
    },
    async load() {
      this.loadError = null;
      try {
        this.items = await browser.aerith.fetchIndex();
      } catch (ex) {
        console.error(ex);
        this.loadError = 'Couldn\'t reach the library.';
      }
    },
    matchesFilter(item) {
      switch (this.filter) {
        case 'all': return true;
        case 'installed': return !!this.installed[item.id];
        case 'favorites': return this.favorites.includes(item.id);
        default: return item.type == this.filter;
      }
    },
    toggleFavorite({ id }) {
      this.favorites = this.favorites.includes(id)
        ? this.favorites.filter(favorite => favorite != id)
        : [...this.favorites, id];
      browser.storage.local.set({ [FAVORITES_KEY]: [...this.favorites] });
    },
    hasUpdate(item) {
      return !!item.file.url && this.installed[item.id].file != item.file.url;
    },
    async run(item, action) {
      if (this.busy) return;
      this.busy = item.id;
      this.asking = null;
      this.$delete(this.errors, item.id);
      try {
        await action();
      } catch (ex) {
        console.error(ex);
        this.$set(this.errors, item.id, ex.message || String(ex));
      } finally {
        this.busy = null;
      }
    },
    async download({ file }, onStatus) {
      if (this.downloaded?.url == file.url) return this.downloaded.bytes;
      onStatus('Downloading…');
      const bytes = await browser.aerith.fetchFile(file.url, done => onStatus(`Downloading… ${Math.round(done * 100)}%`));
      this.downloaded = { url: file.url, bytes };
      return bytes;
    },
    install(item) {
      return this.run(item, async () => {
        const bytes = await this.download(item, status => { this.status = status; });
        await this.prepareAndCommit(item, [{ name: item.file.name, bytes }]);
      });
    },
    async prepareAndCommit(item, files) {
      const prepared = await prepare(item, files, status => { this.status = status; });
      if (prepared.hasScript || prepared.replacesOwn) {
        this.asking = { item, prepared: Object.freeze(prepared) };
        return;
      }
      await this.save(item, prepared);
    },
    finish(item, prepared) {
      return this.run(item, () => this.save(item, prepared));
    },
    async save(item, prepared) {
      this.status = 'Installing…';
      this.installed = await commit(item, prepared);
      this.$emit('changed');
      browser.aerith.countDownload(item.id)
        .then(downloads => { item.downloads = downloads; })
        .catch(ex => console.warn('Download not counted', ex));
    },
    remove(item) {
      return this.run(item, async () => {
        this.status = 'Removing…';
        this.installed = await uninstall(item.id);
        this.$emit('changed');
      });
    }
  }
}
