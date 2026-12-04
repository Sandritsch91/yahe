/**
 * The built-in commands (toolbar buttons) and the popups they open. The import order is the order in which
 * commands and plugins register.
 */
import '../video';
import './basic';
import './links';
import './images';
import './tables';
import './characters';
import './context-bars';
import './media-resize';

export { insertLink, type LinkData, normalizeUrl, removeLink } from './links';
export { insertTable } from './tables';
