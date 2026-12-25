const platform = process.platform === 'darwin' ? 'darwin' : 'linux'
const arch = process.arch === 'arm64' ? 'arm64' : 'x64'

export const BINARY_NAME = 'uniku'

/** The release artifact for this machine, such as `uniku-darwin-arm64`. */
export const ARTIFACT_NAME = `${BINARY_NAME}-${platform}-${arch}`
