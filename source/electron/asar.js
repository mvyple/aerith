function open(archive) {
  let header = JSON.parse(archive.toString('utf8', 16, 16 + archive.readUInt32LE(12)));
  let start = 8 + archive.readUInt32LE(4);
  let read = ({ offset, size }) => archive.subarray(start + Number(offset), start + Number(offset) + size);
  return { header, read };
}

function readFile(archive, path) {
  let { header, read } = open(archive);
  return read(path.split('/').reduce((entry, name) => entry.files[name], header));
}

function replaceFolder(archive, folder, files) {
  let { header, read } = open(archive);
  let contents = [];
  let offset = 0;
  function add(entry, data) {
    entry.size = data.length;
    entry.offset = String(offset);
    offset += data.length;
    contents.push(data);
  }

  delete header.files[folder];
  (function keep(entry) {
    if (entry.files) Object.values(entry.files).forEach(keep);
    else if (entry.offset != null) add(entry, read(entry));
  })(header);

  let root = header.files[folder] = { files: {} };
  for (let [path, data] of Object.entries(files)) {
    let names = path.split('/');
    let name = names.pop();
    let parent = names.reduce((entry, name) => entry.files[name] ||= { files: {} }, root);
    add(parent.files[name] = {}, data);
  }

  let json = Buffer.from(JSON.stringify(header));
  let padded = Math.ceil(json.length / 4) * 4;
  let head = Buffer.alloc(16 + padded);
  head.writeUInt32LE(4, 0);
  head.writeUInt32LE(8 + padded, 4);
  head.writeUInt32LE(4 + padded, 8);
  head.writeUInt32LE(json.length, 12);
  json.copy(head, 16);
  return Buffer.concat([head, ...contents]);
}

module.exports = { readFile, replaceFolder };
