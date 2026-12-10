import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';

const BOKEH_ASSETS = {
  bubbleMint: require('@/assets/images/bokeh-bubble-mint.png'),
  orbSoft: require('@/assets/images/bokeh-orb-soft.png'),
  glassCoin: require('@/assets/images/bokeh-glass-coin.png'),
  confetti: require('@/assets/images/bokeh-confetti.png'),
  sparkle: require('@/assets/images/bokeh-sparkle.png'),
};

interface MintVioletBackdropProps {
  /**
   * When true, uses softer pastel waves so content-heavy tab screens remain effortless to read.
   * When false (Login), renders the bold vibrant Mint top + Violet bottom wave from the hero mockup.
   */
  subtle?: boolean;
}

export function MintVioletBackdrop({ subtle = false }: MintVioletBackdropProps) {
  const topOpacity = subtle ? 0.34 : 1;
  const botOpacity = subtle ? 0.28 : 1;

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 390 844">
        <Defs>
          <LinearGradient id="baseCanvas" x1="0" y1="0" x2="0.4" y2="1">
            <Stop offset="0%" stopColor="#E6FCF5" />
            <Stop offset="48%" stopColor="#F2F7FB" />
            <Stop offset="100%" stopColor="#ECE9FE" />
          </LinearGradient>
          <LinearGradient id="mintWaveGrad" x1="0" y1="0" x2="1" y2="0.9">
            <Stop offset="0%" stopColor="#00D49F" />
            <Stop offset="55%" stopColor="#14D8A7" />
            <Stop offset="100%" stopColor="#7CF0CE" />
          </LinearGradient>
          <LinearGradient id="violetWaveGrad" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0%" stopColor="#A78BFA" />
            <Stop offset="50%" stopColor="#7C3AED" />
            <Stop offset="100%" stopColor="#5B21B6" />
          </LinearGradient>
          <RadialGradient id="centerGlow" cx="50%" cy="21%" r="42%">
            <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.9" />
            <Stop offset="45%" stopColor="#D1FAE5" stopOpacity="0.45" />
            <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id="bokehSoft" cx="50%" cy="50%" r="50%">
            <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.55" />
            <Stop offset="65%" stopColor="#FFFFFF" stopOpacity="0.18" />
            <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </RadialGradient>
        </Defs>

        {/* Soft Mint-to-Lavender base */}
        <Rect x="0" y="0" width="390" height="844" fill="url(#baseCanvas)" />

        {/* Top Mint Flowing Wave */}
        <Path
          d="M 0 0 L 390 0 L 390 190 C 310 155, 205 245, 0 280 Z"
          fill="url(#mintWaveGrad)"
          fillOpacity={topOpacity}
        />
        <Path
          d="M 0 0 L 390 0 L 390 120 C 280 95, 160 175, 0 205 Z"
          fill="#00C896"
          fillOpacity={subtle ? 0.12 : 0.35}
        />

        {/* Bottom Violet Flowing Wave */}
        <Path
          d="M 0 650 C 120 695, 275 615, 390 555 L 390 844 L 0 844 Z"
          fill="url(#violetWaveGrad)"
          fillOpacity={botOpacity}
        />
        <Path
          d="M 0 725 C 140 760, 290 695, 390 660 L 390 844 L 0 844 Z"
          fill="#6D28D9"
          fillOpacity={subtle ? 0.14 : 0.42}
        />

        {/* Soft spotlight behind mascot/header */}
        {!subtle ? <Circle cx="195" cy="175" r="165" fill="url(#centerGlow)" /> : null}

        {/* Feathered bokeh glow for subtle tab screens */}
        {subtle ? (
          <>
            <Circle cx="48" cy="72" r="32" fill="url(#bokehSoft)" fillOpacity={0.45} />
            <Circle cx="346" cy="94" r="22" fill="url(#bokehSoft)" fillOpacity={0.35} />
            <Circle cx="332" cy="770" r="36" fill="url(#bokehSoft)" fillOpacity={0.32} />
            <Circle cx="52" cy="788" r="26" fill="url(#bokehSoft)" fillOpacity={0.4} />
          </>
        ) : null}
      </Svg>

      {/* Rich AI-designed translucent bokeh bubbles, glass coin & confetti for hero screens */}
      {!subtle ? (
        <>
          <Image
            source={BOKEH_ASSETS.bubbleMint}
            style={[styles.fxAsset, { top: 20, left: 12, width: 78, height: 78, opacity: 0.8 }]}
            resizeMode="contain"
          />
          <Image
            source={BOKEH_ASSETS.orbSoft}
            style={[styles.fxAsset, { top: 42, right: 18, width: 38, height: 38, opacity: 0.74 }]}
            resizeMode="contain"
          />
          <Image
            source={BOKEH_ASSETS.glassCoin}
            style={[styles.fxAsset, { bottom: 26, left: 12, width: 58, height: 58, opacity: 0.82 }]}
            resizeMode="contain"
          />
          <Image
            source={BOKEH_ASSETS.confetti}
            style={[styles.fxAsset, { bottom: 24, left: 76, width: 40, height: 40, opacity: 0.75 }]}
            resizeMode="contain"
          />
          <Image
            source={BOKEH_ASSETS.glassCoin}
            style={[
              styles.fxAsset,
              { bottom: 24, right: 14, width: 56, height: 56, opacity: 0.72, transform: [{ rotate: '32deg' }] },
            ]}
            resizeMode="contain"
          />
          <Image
            source={BOKEH_ASSETS.bubbleMint}
            style={[styles.fxAsset, { bottom: 42, right: 78, width: 48, height: 48, opacity: 0.5 }]}
            resizeMode="contain"
          />
          <Image
            source={BOKEH_ASSETS.confetti}
            style={[
              styles.fxAsset,
              { bottom: 18, right: 76, width: 34, height: 34, opacity: 0.65, transform: [{ rotate: '48deg' }] },
            ]}
            resizeMode="contain"
          />
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fxAsset: {
    position: 'absolute',
  },
});
