import React from 'react';
import TestRenderer from 'react-test-renderer';
import { ThemeProvider } from 'styled-components/native';
import { createTheme } from '../src/app/theme/theme';
import CommunityStackHeader from '../src/navigation/CommunityStackHeader';

let mockScale = 1;
let mockKeyboardVisible = false;
jest.mock('../src/app/providers/ResponsiveTypographyProvider', () => ({
  useResponsiveTypography: () => ({ widthBand: 0, readingScale: mockScale }),
}));
jest.mock('react-native-keyboard-controller', () => ({
  useKeyboardState: (select: (state: { isVisible: boolean }) => boolean) =>
    select({ isVisible: mockKeyboardVisible }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 24, right: 0, bottom: 24, left: 0 }),
}));

describe('community comment reading space', () => {
  it.each([1, 1.5, 2])('keeps the title and restores the subtitle on keyboard Back at scale %s', async scale => {
    mockScale = scale;
    mockKeyboardVisible = false;
    const render = (name: string) => (
      <ThemeProvider theme={createTheme('light')}>
        <CommunityStackHeader back={undefined} route={{ key: name, name }} options={{ title: '댓글(8)' }} />
      </ThemeProvider>
    );
    let tree!: TestRenderer.ReactTestRenderer;
    await TestRenderer.act(async () => { tree = TestRenderer.create(render('CommunityComments')); });
    const hasSubtitle = () => tree.root.findAllByProps({ testID: 'app-header-subtitle' }).length > 0;
    expect(hasSubtitle()).toBe(true);
    mockKeyboardVisible = true;
    await TestRenderer.act(async () => { tree.update(render('CommunityComments')); });
    expect(hasSubtitle()).toBe(scale === 1);
    expect(tree.root.findAllByProps({ children: '댓글(8)' }).length).toBeGreaterThan(0);
    await TestRenderer.act(async () => { tree.update(render('CommunityDetail')); });
    expect(hasSubtitle()).toBe(true);
    mockKeyboardVisible = false;
    await TestRenderer.act(async () => { tree.update(render('CommunityComments')); });
    expect(hasSubtitle()).toBe(true);
    await TestRenderer.act(async () => { tree.unmount(); });
  });
});
