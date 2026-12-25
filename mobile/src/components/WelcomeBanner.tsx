import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Icon } from './Icon';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { colors, font, radius, space } from '../theme';

const { sky, ink, accent, body } = colors.banner;

export function WelcomeBanner() {
  const { width, fontScale } = useWindowDimensions();
  const wide = width >= 720 && fontScale <= 1.15;
  const date = new Date().toLocaleDateString('en-US', { dateStyle: 'full' });
  return (
    <View style={[styles.banner, { paddingBottom: wide ? space.xl : 146 }]}>
      <View style={wide ? StyleSheet.absoluteFill : styles.mobileArt} pointerEvents="none">
        <Image
          source={wide ? require('../../assets/forest.webp') : require('../../assets/forest-portrait.webp')}
          style={StyleSheet.absoluteFill}
          contentPosition="bottom right"
          contentFit="cover"
        />
        <LinearGradient
          colors={[sky, 'rgba(230,242,233,0)']}
          start={wide ? { x: 0.44, y: 0 } : { x: 0, y: 0 }}
          end={wide ? { x: 0.8, y: 0 } : { x: 0, y: 0.35 }}
          style={StyleSheet.absoluteFill}
        />
      </View>
      <View style={{ width: wide ? '54%' : '100%', gap: space.md }}>
        <View style={styles.date}>
          <Icon name="calendar" color={accent} size={17} />
          <Text style={styles.dateText}>{date}</Text>
        </View>
        <Text accessibilityRole="header" style={[styles.heading, { fontSize: wide ? 36 : 29 }]}>
          Welcome to <Text style={{ color: accent }}>wildTasks</Text>
        </Text>
        <Text style={styles.description}>
          Manage forest projects, coordinate your team, and track field observations in one place.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { backgroundColor: sky, borderRadius: radius.card, overflow: 'hidden', padding: space.xl },
  mobileArt: { position: 'absolute', bottom: 0, right: 0, left: 0, height: 174 },
  date: { flexDirection: 'row', gap: space.sm, alignItems: 'center' },
  dateText: { color: body, fontSize: 13, flexShrink: 1, fontFamily: font.medium },
  heading: { color: ink, fontFamily: font.bold, letterSpacing: -1 },
  description: { color: body, fontFamily: font.regular, fontSize: 16, lineHeight: 24 },
});
