import { expect, it, onTestFinished } from 'vitest'
import { composeWorktreeId } from '../../../../shared/worktree/id'
import { translateWorktreePath } from '../../worktrees/catalog/worktree-path-comparison'
import { translateWslOutputPath, translateWslOutputPaths } from './wsl-path-translation'

// Windows Git lists `C:/…`; WSL Git's `/mnt/c/…` must translate to the same spelling (#57602).
it('translates a WSL drive path to the forward-slash spelling Windows Git lists', () => {
  expect(
    translateWslOutputPath('/mnt/c/Users/dev/task', 'C:\\Users\\dev\\repo', { wslDistro: 'Ubuntu' })
  ).toBe('C:/Users/dev/task')
})

it('gives a WSL listing and a Windows listing of one checkout the same worktree id', () => {
  const fromWsl = translateWorktreePath('/mnt/c/Users/dev/task', 'C:\\Users\\dev\\repo', {
    wslDistro: 'Ubuntu'
  })
  const fromWindowsGit = 'C:/Users/dev/task'
  expect(composeWorktreeId('repo-1', fromWsl)).toBe(composeWorktreeId('repo-1', fromWindowsGit))
})

// The main checkout keeps Windows Git's `C:/` spelling under both Gits, so its id never moves.
it('spells the main checkout as Windows Git does under WSL Git', () => {
  // On a Windows desktop, where repo.path is spelled `C:\\…`.
  const realPlatform = process.platform
  Object.defineProperty(process, 'platform', { configurable: true, value: 'win32' })
  onTestFinished(() => {
    Object.defineProperty(process, 'platform', { configurable: true, value: realPlatform })
  })
  const repoPath = 'C:\\Users\\dev\\repo'
  expect(translateWorktreePath('/mnt/c/Users/dev/repo', repoPath, { wslDistro: 'Ubuntu' })).toBe(
    'C:/Users/dev/repo'
  )
  expect(translateWorktreePath('C:/Users/dev/repo', repoPath, {})).toBe('C:/Users/dev/repo')
})

// Fork: a repo inside the distro keeps its /mnt/<drive> worktrees on the distro UNC path.
it('keeps drvfs worktrees of a repo inside the distro on the distro UNC path', () => {
  const realPlatform = process.platform
  Object.defineProperty(process, 'platform', { configurable: true, value: 'win32' })
  onTestFinished(() => {
    Object.defineProperty(process, 'platform', { configurable: true, value: realPlatform })
  })
  expect(
    translateWslOutputPaths(
      'worktree /home/me/repo\nworktree /mnt/c/Projects/repo-content\n',
      '\\\\wsl.localhost\\Ubuntu\\home\\me\\repo'
    )
  ).toBe(
    'worktree \\\\wsl.localhost\\Ubuntu\\home\\me\\repo\n' +
      'worktree \\\\wsl.localhost\\Ubuntu\\mnt\\c\\Projects\\repo-content\n'
  )
})
