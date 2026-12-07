const { getDefaultConfig } = require('expo/metro-config')
const path = require('path')

const config = getDefaultConfig(__dirname)
const repoRoot = path.resolve(__dirname, '../..')

config.watchFolders = [repoRoot]

module.exports = config
