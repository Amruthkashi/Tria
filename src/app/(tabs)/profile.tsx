import React from 'react';
import { View, Text, StyleSheet, Pressable, Alert } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useThemeStore } from '@/stores/themeStore';
import { getThemeColors } from '@/constants/theme';
import { useAuthStore } from '@/stores/authStore';

export default function ProfileScreen() {
  const isDark = useThemeStore((s) => s.isDark);
  const theme = getThemeColors(isDark);
  const user = useAuthStore((s) => s.user);
  const profile = useAuthStore((s) => s.profile);
  const logout = useAuthStore((s) => s.logout);

  const activeRole = useAuthStore((s) => s.activeRole);
  const setActiveRole = useAuthStore((s) => s.setActiveRole);

  const rawName = profile?.fullName || profile?.username || user?.user_metadata?.username || 'Sarah';
  const email = user?.email || profile?.email || 'traveler@tria.app';
  const initials = (rawName.split(' ').map((n: string) => n[0]).join('').slice(0, 2) || 'SP').toUpperCase();

  // Username handle — prefer DB profile, fall back to Supabase user_metadata
  const rawUsername: string | undefined =
    profile?.username || user?.user_metadata?.username;
  const usernameHandle = rawUsername ? `@${rawUsername}` : null;

  // Member since — derived from Supabase user.created_at (ISO 8601 string)
  let memberSince: string | null = null;
  try {
    const createdAt = user?.created_at;
    if (createdAt) {
      const d = new Date(createdAt);
      if (!isNaN(d.getTime())) {
        memberSince = d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
      }
    }
  } catch {
    // silently ignore parse errors
  }

  const handleLogout = async () => {
    await logout();
    router.replace('/auth');
  };

  return (
    <SafeAreaView
      style={[
        styles.container,
        { backgroundColor: isDark ? '#0D1120' : '#F4F6FA' },
      ]}
      edges={['top', 'bottom']}
    >
      <View style={styles.header}>
        <Text style={[styles.headerTitle, { color: isDark ? '#D8DDED' : '#1A2235' }]}>
          My Profile
        </Text>
      </View>

      <View style={styles.content}>
        {/* User Card */}
        <View
          style={[
            styles.profileCard,
            {
              backgroundColor: isDark ? 'rgba(18, 25, 42, 0.92)' : '#FFFFFF',
              borderColor: isDark ? 'rgba(255,255,255,0.06)' : '#EAECF2',
            },
          ]}
        >
          <View style={styles.avatarCircle}>
            <Text style={styles.avatarText}>{initials}</Text>
          </View>
          <Text style={[styles.nameText, { color: isDark ? '#D8DDED' : '#1A2235' }]}>
            {rawName}
          </Text>
          <Text style={[styles.emailText, { color: isDark ? '#8792A8' : '#6B7590' }]}>
            {email}
          </Text>

          {/* Username handle */}
          {usernameHandle ? (
            <Text style={[styles.usernameText, { color: isDark ? '#5B7FA6' : '#4A7FA5' }]}>
              {usernameHandle}
            </Text>
          ) : null}

          {/* Member since */}
          {memberSince ? (
            <View style={styles.memberSinceRow}>
              <Ionicons
                name="calendar-outline"
                size={12}
                color={isDark ? '#5B7FA6' : '#8098B4'}
                style={{ marginRight: 4 }}
              />
              <Text style={[styles.memberSinceText, { color: isDark ? '#5B7FA6' : '#8098B4' }]}>
                Member since {memberSince}
              </Text>
            </View>
          ) : null}

          <View style={styles.badgeRow}>
            <View style={styles.planBadge}>
              <Ionicons name="sparkles" size={12} color="#7AA0C4" style={{ marginRight: 4 }} />
              <Text style={styles.planBadgeText}>TRIA STUDIO MEMBER</Text>
            </View>

            <View
              style={[
                styles.planBadge,
                {
                  marginLeft: 8,
                  backgroundColor:
                    activeRole === 'agent'
                      ? 'rgba(29, 76, 125, 0.25)'
                      : 'rgba(0, 180, 216, 0.18)',
                },
              ]}
            >
              <Ionicons
                name={activeRole === 'agent' ? 'briefcase' : 'person'}
                size={11}
                color={activeRole === 'agent' ? '#7AA0C4' : '#00B4D8'}
                style={{ marginRight: 4 }}
              />
              <Text
                style={[
                  styles.planBadgeText,
                  { color: activeRole === 'agent' ? '#7AA0C4' : '#00B4D8' },
                ]}
              >
                {activeRole === 'agent' ? 'TRAVEL AGENT' : 'NORMAL USER'}
              </Text>
            </View>
          </View>
        </View>

        {/* Account Actions */}
        <View style={styles.actionSection}>
          {/* Quick Role Switcher */}
          <Pressable
            style={[
              styles.actionButton,
              {
                backgroundColor: isDark ? 'rgba(18, 25, 42, 0.92)' : '#FFFFFF',
                borderColor: isDark ? 'rgba(255,255,255,0.06)' : '#EAECF2',
              },
            ]}
            onPress={async () => {
              const nextRole = activeRole === 'agent' ? 'user' : 'agent';
              await setActiveRole(nextRole);
              Alert.alert(
                'Role Switched',
                `Switched to ${nextRole === 'agent' ? 'Travel Agent' : 'Normal User'} portal.`
              );
            }}
          >
            <Ionicons name="swap-horizontal" size={20} color="#00B4D8" style={{ marginRight: 12 }} />
            <Text style={[styles.actionButtonText, { color: isDark ? '#D8DDED' : '#1A2235' }]}>
              Switch to {activeRole === 'agent' ? 'Normal User' : 'Travel Agent'} Portal
            </Text>
            <Ionicons name="chevron-forward" size={18} color="#8792A8" style={{ marginLeft: 'auto' }} />
          </Pressable>

          <Pressable
            style={[
              styles.actionButton,
              {
                backgroundColor: isDark ? 'rgba(18, 25, 42, 0.92)' : '#FFFFFF',
                borderColor: isDark ? 'rgba(255,255,255,0.06)' : '#EAECF2',
              },
            ]}
            onPress={() => router.push('/auth')}
          >
            <Ionicons name="key-outline" size={20} color="#1d4c7d" style={{ marginRight: 12 }} />
            <Text style={[styles.actionButtonText, { color: isDark ? '#D8DDED' : '#1A2235' }]}>
              Switch Account / Login
            </Text>
            <Ionicons name="chevron-forward" size={18} color="#8792A8" style={{ marginLeft: 'auto' }} />
          </Pressable>

          <Pressable
            style={[
              styles.logoutButton,
              {
                backgroundColor: isDark ? 'rgba(239,68,68,0.12)' : '#FEF2F2',
                borderColor: isDark ? 'rgba(239,68,68,0.25)' : '#FECACA',
              },
            ]}
            onPress={handleLogout}
          >
            <Ionicons name="log-out-outline" size={20} color="#EF4444" style={{ marginRight: 10 }} />
            <Text style={styles.logoutButtonText}>Sign Out</Text>
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  content: {
    flex: 1,
    padding: 20,
    justifyContent: 'space-between',
  },
  profileCard: {
    alignItems: 'center',
    borderRadius: 20,
    padding: 24,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  avatarCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#1d4c7d',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
    shadowColor: '#1d4c7d',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: '800',
  },
  nameText: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.3,
    marginBottom: 4,
  },
  emailText: {
    fontSize: 13,
    fontWeight: '500',
    marginBottom: 4,
  },
  usernameText: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 6,
    letterSpacing: 0.2,
  },
  memberSinceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  memberSinceText: {
    fontSize: 11,
    fontWeight: '500',
    letterSpacing: 0.1,
  },
  badgeRow: {
    flexDirection: 'row',
  },
  planBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(29, 76, 125, 0.16)',
    borderColor: 'rgba(29, 76, 125, 0.35)',
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 4.5,
    borderRadius: 12,
  },
  planBadgeText: {
    color: '#7AA0C4',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  actionSection: {
    gap: 12,
    marginBottom: 16,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
  },
  actionButtonText: {
    fontSize: 14,
    fontWeight: '700',
  },
  logoutButton: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 15,
    borderRadius: 14,
    borderWidth: 1,
  },
  logoutButtonText: {
    color: '#EF4444',
    fontSize: 14,
    fontWeight: '800',
  },
});
