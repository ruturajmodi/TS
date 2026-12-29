/**
 * Hash-based SPA Router (100% GitHub Pages compatible)
 */
import { state } from './state.js';
import { eventBus } from './eventBus.js';
import { ALL_REGISTERS } from './config.js';

class Router {
  constructor() {
    this.started = false;
    this.handleHashChange = this.handleHashChange.bind(this);
  }

  start() {
    if (this.started) return;
    this.started = true;
    window.addEventListener('hashchange', this.handleHashChange);
    this.handleHashChange();
  }

  parseRoute() {
    const raw = (window.location.hash || '#/dashboard').replace(/^#\/?/, '').split('?')[0].trim();
    if (!raw || !ALL_REGISTERS.includes(raw)) {
      return 'dashboard';
    }
    return raw;
  }

  navigate(route) {
    const target = ALL_REGISTERS.includes(route) ? route : 'dashboard';
    if (window.location.hash === `#/${target}`) {
      state.set('route', target);
      eventBus.emit('route:changed', target);
    } else {
      window.location.hash = `#/${target}`;
    }
    if (state.get('mobileDrawerOpen')) {
      state.set('mobileDrawerOpen', false);
    }
  }

  handleHashChange() {
    const route = this.parseRoute();
    state.set('route', route);
    eventBus.emit('route:changed', route);
  }
}

export const router = new Router();
