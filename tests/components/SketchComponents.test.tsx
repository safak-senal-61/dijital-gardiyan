import React from 'react';
import { Text } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { SketchButton, SketchCard, SketchInput } from '@/components/hand-drawn';
import { DesignProvider } from '@/design-system/theme';

function withDesign(ui: React.ReactElement) {
  return render(<DesignProvider mode="paper">{ui}</DesignProvider>);
}

describe('Hand-drawn UI bileşen testleri (RNTL)', () => {
  it('SketchButton etiketi gösterir ve tıklamayı iletir', async () => {
    const onPress = jest.fn();
    await withDesign(<SketchButton label="Odaklan" onPress={onPress} />);
    await fireEvent.press(screen.getByText('Odaklan'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('SketchButton disabled veya loading iken tıklamayı engeller', async () => {
    const onPress = jest.fn();
    const { rerender } = await withDesign(
      <SketchButton label="Kaydet" onPress={onPress} disabled />,
    );
    await fireEvent.press(screen.getByRole('button'));
    expect(onPress).not.toHaveBeenCalled();

    await rerender(
      <DesignProvider mode="paper">
        <SketchButton label="Kaydet" onPress={onPress} loading />
      </DesignProvider>,
    );
    await fireEvent.press(screen.getByRole('button'));
    expect(onPress).not.toHaveBeenCalled();
  });

  it('SketchCard içeriğini çizer ve onPress destekler', async () => {
    const onPress = jest.fn();
    await withDesign(
      <SketchCard onPress={onPress}>
        <Text>Günlük Özet</Text>
      </SketchCard>,
    );
    await fireEvent.press(screen.getByText('Günlük Özet'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('SketchInput etiket ve metin değişimini işler', async () => {
    const onChangeText = jest.fn();
    await withDesign(
      <SketchInput label="E-posta" value="test@ornek.com" onChangeText={onChangeText} />,
    );
    expect(screen.getByText('E-posta')).toBeTruthy();
    await fireEvent.changeText(screen.getByDisplayValue('test@ornek.com'), 'yeni@ornek.com');
    expect(onChangeText).toHaveBeenCalledWith('yeni@ornek.com');
  });
});
