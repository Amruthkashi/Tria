import { Tabs } from 'expo-router';
import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { BlurView } from 'expo-blur';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useThemeStore } from '@/stores/themeStore';
import { useAuthStore } from '@/stores/authStore';

// ── Agent Tabs Configuration ──────────────────────────────────────────────────
const AGENT_TAB_ICONS: Record<
  string,
  { focused: keyof typeof Ionicons.glyphMap; unfocused: keyof typeof Ionicons.glyphMap }
> = {
  index: { focused: 'home', unfocused: 'home-outline' },
  explore: { focused: 'briefcase', unfocused: 'briefcase-outline' },
  chat: { focused: 'chatbubble-ellipses', unfocused: 'chatbubble-ellipses-outline' },
  wallet: { focused: 'people', unfocused: 'people-outline' },
  profile: { focused: 'settings', unfocused: 'settings-outline' },
};

const AGENT_TAB_LABELS: Record<string, string> = {
  index: 'Home',
  explore: 'Itineraries',
  chat: 'AI Chat',
  wallet: 'Clients',
  profile: 'Settings',
};

// ── Normal User Tabs Configuration ───────────────────────────────────────────
const USER_TAB_ICONS: Record<
  string,
  { focused: keyof typeof Ionicons.glyphMap; unfocused: keyof typeof Ionicons.glyphMap }
> = {
  index: { focused: 'home', unfocused: 'home-outline' },
  explore: { focused: 'compass', unfocused: 'compass-outline' },
  chat: { focused: 'sparkles', unfocused: 'sparkles-outline' },
  wallet: { focused: 'map', unfocused: 'map-outline' },
  profile: { focused: 'person', unfocused: 'person-outline' },
};

const USER_TAB_LABELS: Record<string, string> = {
  index: 'Home',
  explore: 'Explore',
  chat: 'AI Concierge',
  wallet: 'Trips',
  profile: 'Profile',
};

function CustomTabBar({ state, descriptors, navigation }: any) {
  const isDark = useThemeStore((s) => s.isDark);
  const activeRole = useAuthStore((s) => s.activeRole);
  const insets = useSafeAreaInsets();

  const isUser = activeRole === 'user';
  const tabIconsMap = isUser ? USER_TAB_ICONS : AGENT_TAB_ICONS;
  const tabLabelsMap = isUser ? USER_TAB_LABELS : AGENT_TAB_LABELS;

  const activeColor = isDark ? '#FFFFFF' : '#0F172A';
  const inactiveColor = isDark ? '#64748B' : '#0284C7';

  return (
    <View style={styles.tabBarContainer}>
      <BlurView
        intensity={85}
        tint={isDark ? 'dark' : 'light'}
        style={[
          styles.tabBar,
          {
            backgroundColor: isDark ? 'rgba(11, 17, 30, 0.95)' : 'rgba(255, 255, 255, 0.96)',
            borderTopColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#EAEFF5',
            paddingBottom: Math.max(insets.bottom, 12),
          },
        ]}
      >
        {state.routes.map((route: any, index: number) => {
          const isFocused = state.index === index;

          const onPress = () => {
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });

            if (!isFocused && !event.defaultPrevented) {
              navigation.navigate(route.name);
            }
          };

          const icons = tabIconsMap[route.name] || {
            focused: 'help-circle',
            unfocused: 'help-circle-outline',
          };
          const iconName = isFocused ? icons.focused : icons.unfocused;
          const label = tabLabelsMap[route.name] || route.name;

          return (
            <Pressable
              key={route.key}
              onPress={onPress}
              style={styles.tabItem}
              hitSlop={6}
            >
              <Ionicons
                name={iconName}
                size={22}
                color={isFocused ? activeColor : inactiveColor}
              />
              <Text
                style={[
                  styles.tabLabel,
                  {
                    color: isFocused ? activeColor : inactiveColor,
                    fontWeight: isFocused ? '800' : '600',
                  },
                ]}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </BlurView>
    </View>
  );
}

export default function TabLayout() {
  return (
    <Tabs
      tabBar={(props) => <CustomTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="explore" />
      <Tabs.Screen name="chat" />
      <Tabs.Screen name="wallet" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabBarContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
  },
  tabBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    borderTopWidth: 1,
    paddingTop: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 8,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  tabLabel: {
    fontSize: 10.5,
    letterSpacing: -0.1,
  },
});
