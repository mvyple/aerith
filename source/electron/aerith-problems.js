// what went wrong while the game was loading
const { app } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');
const manifest = require('../../desktop-manifest.js');

const MAX_LOG_BYTES = 200 * 1000;

let problems = [];
let listener = () => {};

function log(problem) {
  let file = path.join(app.getPath('userData'), 'aerith', 'errors.log');
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    if (fs.existsSync(file) && fs.statSync(file).size > MAX_LOG_BYTES) fs.rmSync(file);
    fs.appendFileSync(file, `${new Date().toISOString()} v${manifest.aerith_version} ${problem.source}\n${problem.details}\n\n`);
  } catch(ex) {
    console.error('Failed to write errors.log', ex);
  }
}

module.exports = {
  list: () => problems,
  onChange(callback) {
    listener = callback;
  },
  report(source, error) {
    let details = String(error?.stack || error).split('\n').slice(0, 4).join('\n').replaceAll(os.homedir(), '~');
    if (problems.some(problem => problem.source == source && problem.details == details)) return;
    let problem = { source, details };
    problems.push(problem);
    log(problem);
    listener(problems);
  },
  clear() {
    problems = [];
    listener(problems);
  }
};
