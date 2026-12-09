const fs=require('node:fs'),assert=require('node:assert/strict')
const config=JSON.parse(fs.readFileSync(process.argv[2],'utf8'))
const splash=config.plugins.find(p=>Array.isArray(p)&&p[0]==='expo-splash-screen')
assert.ok(splash,'Expo splash plugin required')
assert.equal(splash[1].image,'./assets/splash.png')
assert.equal(splash[1].backgroundColor,'#121018')
assert.equal(config.icon,'./assets/icon.png')
function png(path){const b=fs.readFileSync(path);assert.equal(b.subarray(1,4).toString(),'PNG');return {width:b.readUInt32BE(16),height:b.readUInt32BE(20),color:b[25]}}
const icon=png(config.icon);assert.equal(icon.width,1024);assert.equal(icon.height,1024);assert.equal(icon.color,2,'iOS icon must be opaque RGB')
for(const path of [splash[1].image,'./assets/brandmark.png',config.android.adaptiveIcon.foregroundImage]){const p=png(path);assert.ok(p.width>0&&p.height>0)}
console.log('Verified Expo native brand assets and splash config')
