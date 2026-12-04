/**
 * The built-in commands (toolbar buttons) and the popups they open. The import order is the order in which
 * commands and plugins register.
 *
 * A feature module imports only modules that register nothing (lookups such as linkAt, videoAt and currentCell
 * live in src/links.ts, src/video.ts and src/table.ts), so each feature can be loaded alone; the structure test
 * checks this.
 */
import './video';
import './basic';
import './links';
import './images';
import './files';
import './tables';
import './characters';
import './context-bars';
import './media-resize';
import './table-resize';
import './media-move';

export { insertTable } from './tables';
