import React, { useState, useEffect } from 'react';
import {
  View, Text, TextInput, Pressable, StyleSheet,
  KeyboardAvoidingView, Platform, ScrollView,
  Animated as RNAnimated, Image, ActivityIndicator,
} from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useThemeStore } from '@/stores/themeStore';
import { useAuthStore } from '@/stores/authStore';
import { Colors } from '@/constants/theme';

const BG_IMAGES_DARK = [
  'https://images.unsplash.com/photo-1503899036084-c55cdd92da26?w=800&auto=format&fit=crop&q=80', // Tokyo night skyline
  'https://images.unsplash.com/photo-1540959733332-eab4deceeaf7?w=800&auto=format&fit=crop&q=80', // Tokyo neon night
  'https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?w=800&auto=format&fit=crop&q=80', // Kyoto lantern alley
  'https://images.unsplash.com/photo-1490730141103-6cac27aaab94?w=800&auto=format&fit=crop&q=80', // Moody sunset coast
  'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=800&auto=format&fit=crop&q=80', // Yosemite twilight
];

const BG_IMAGES_LIGHT = [
  'https://images.unsplash.com/photo-1533105079780-92b9be482077?w=800&auto=format&fit=crop&q=80', // Sunlit Santorini white cliff houses & azure sea
  'https://images.unsplash.com/photo-1507525428033-b723cf961d3e?w=800&auto=format&fit=crop&q=80', // Tropical bright white sand beach & turquoise ocean
  'https://images.unsplash.com/photo-1506905925346-21bda4d32df4?w=800&auto=format&fit=crop&q=80', // Sunny emerald Swiss alpine lake & peaks
  'https://images.unsplash.com/photo-1537996194471-e657df975ab4?w=800&auto=format&fit=crop&q=80', // Sunlit Bali tropical resort & palm trees
  'https://images.unsplash.com/photo-1512453979798-5ea266f8880c?w=800&auto=format&fit=crop&q=80', // Sunny Dubai coastal marina skyline
];

// ── Small helper: Upper-case label above each input ───────────────────────────
function FieldLabel({ text, right, isDark = true }: { text: string; right?: React.ReactNode; isDark?: boolean }) {
  return (
    <View style={fieldStyles.labelRow}>
      <Text style={[fieldStyles.labelText, { color: isDark ? '#94A3B8' : '#475569' }]}>{text}</Text>
      {right}
    </View>
  );
}

const fieldStyles = StyleSheet.create({
  labelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  labelText: { fontSize: 10, fontWeight: '800', letterSpacing: 1.3 },
});

// ── Section header (accent bar + text) ───────────────────────────────────────
function SectionHeader({ title, isDark = true }: { title: string; isDark?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 14, marginTop: 4 }}>
      <View style={{ width: 3, height: 14, borderRadius: 2, backgroundColor: '#2563EB', marginRight: 8 }} />
      <Text style={{ fontSize: 10, fontWeight: '900', color: isDark ? '#A5B4FC' : '#2563EB', letterSpacing: 1.5 }}>
        {title.toUpperCase()}
      </Text>
    </View>
  );
}

// ─── Auth Screen ──────────────────────────────────────────────────────────────
export default function AuthScreen() {
  const insets = useSafeAreaInsets();
  const { isDark, toggleTheme } = useThemeStore();
  const {
    login,
    register,
    demoLogin,
    loading,
    error,
    infoMessage,
    clearError,
    clearInfo,
    activeRole,
    setActiveRole,
  } = useAuthStore();

  const [activeTab, setActiveTab] = useState<'signin' | 'signup'>('signin');
  const [bgIndex, setBgIndex] = useState(0);
  const [fadeAnim] = useState(new RNAnimated.Value(1));

  // Dynamic travel photography based on theme mode
  const currentBgImages = isDark ? BG_IMAGES_DARK : BG_IMAGES_LIGHT;

  // Form fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // UI helpers
  const [showPw, setShowPw] = useState(false);
  const [showCfPw, setShowCfPw] = useState(false);
  const [localErr, setLocalErr] = useState<string | null>(null);

  // Background crossfade
  useEffect(() => {
    const t = setInterval(() => {
      RNAnimated.timing(fadeAnim, { toValue: 0, duration: 900, useNativeDriver: true }).start(() => {
        setBgIndex((i) => (i + 1) % currentBgImages.length);
        RNAnimated.timing(fadeAnim, { toValue: 1, duration: 900, useNativeDriver: true }).start();
      });
    }, 8000);
    return () => clearInterval(t);
  }, [fadeAnim, currentBgImages.length]);

  const switchTab = (tab: 'signin' | 'signup') => {
    setActiveTab(tab);
    setLocalErr(null);
    clearError();
    clearInfo();
  };

  // ── Sign In ──────────────────────────────────────────────────────────────────
  const handleSignIn = async () => {
    setLocalErr(null);
    clearError();
    if (!activeRole) {
      setLocalErr('Please select your role: Travel Agent or Normal User.');
      return;
    }
    if (!email.trim()) { setLocalErr('Please enter your email address.'); return; }
    if (!password) { setLocalErr('Please enter your password.'); return; }
    try {
      await login(email, password);
      router.replace('/(tabs)' as any);
    } catch (e: any) {
      setLocalErr(e.message);
    }
  };

  // ── Sign Up ──────────────────────────────────────────────────────────────────
  const handleSignUp = async () => {
    setLocalErr(null);
    clearError();
    if (!activeRole) {
      setLocalErr('Please select your role: Travel Agent or Normal User.');
      return;
    }
    if (!username.trim()) { setLocalErr('Please choose a username.'); return; }
    if (!email.trim() || !email.includes('@')) { setLocalErr('Please enter a valid email address.'); return; }
    if (password.length < 6) { setLocalErr('Password must be at least 6 characters.'); return; }
    if (password !== confirmPassword) { setLocalErr('Passwords do not match.'); return; }
    try {
      await register(email, password, username);
      // If email confirmation required, infoMessage is set in the store
      const { session } = useAuthStore.getState();
      if (session) {
        router.replace('/(tabs)' as any);
      } else {
        // Show info msg (email confirmation required), switch to sign-in tab
        switchTab('signin');
      }
    } catch (e: any) {
      setLocalErr(e.message);
    }
  };

  const displayError = localErr || error;
  const displayInfo = infoMessage;

  // ─── Render ───────────────────────────────────────────────────────────────
  return (
    <View style={s.container}>
      {/* Rotating Background */}
      <RNAnimated.View style={[StyleSheet.absoluteFill, { opacity: fadeAnim }]}>
        <Image
          source={{ uri: currentBgImages[bgIndex % currentBgImages.length] }}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
        />
      </RNAnimated.View>

      {/* Scrim: In dark mode, deep navy/black. In light mode, a clean translucent white scrim (0.78) */}
      <View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: isDark ? 'rgba(8,13,26,0.88)' : 'rgba(255,255,255,0.78)' },
        ]}
      />

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.container}>
        <ScrollView
          contentContainerStyle={[
            s.scroll,
            { paddingTop: Math.max(insets.top, 24), paddingBottom: insets.bottom + 20 },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Top bar: theme toggle only (settings button removed) */}
          <View style={s.topBar}>
            <View style={{ flex: 1 }} />
            <Pressable
              style={[
                s.iconBtn,
                {
                  backgroundColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0.85)',
                  borderColor: isDark ? 'rgba(255,255,255,0.14)' : '#CBD5E1',
                },
              ]}
              onPress={toggleTheme}
            >
              <Ionicons
                name={isDark ? 'sunny-outline' : 'moon-outline'}
                size={18}
                color={isDark ? 'rgba(255,255,255,0.85)' : '#475569'}
              />
            </Pressable>
          </View>

          {/* Logo & Brand */}
          <View style={s.brand}>
            <View style={[s.logoBadge, { backgroundColor: '#2563EB', shadowColor: '#2563EB' }]}>
              <Ionicons name="compass" size={28} color="white" />
            </View>
            <Text style={[s.brandName, { color: isDark ? '#FFFFFF' : '#0A1628' }]}>Tria</Text>
            <Text style={[s.brandSub, { color: isDark ? '#94A3B8' : '#64748B' }]}>
              Your Premium AI Travel Companion
            </Text>
          </View>

          {/* Compact Role Selector Tabs */}
          <View style={s.roleSelectorContainer}>
            <View style={s.roleHeaderRow}>
              <Text style={[s.roleSelectHeading, { color: isDark ? '#94A3B8' : '#64748B' }]}>
                SELECT PORTAL ROLE
              </Text>
              {activeRole ? (
                <View
                  style={[
                    s.activeRoleBadge,
                    {
                      backgroundColor:
                        activeRole === 'agent'
                          ? isDark ? 'rgba(29,76,125,0.22)' : 'rgba(37,99,235,0.1)'
                          : 'rgba(0,180,216,0.15)',
                      borderColor:
                        activeRole === 'agent'
                          ? isDark ? 'rgba(29,76,125,0.45)' : 'rgba(37,99,235,0.3)'
                          : 'rgba(0,180,216,0.35)',
                    },
                  ]}
                >
                  <Text
                    style={[
                      s.activeRoleBadgeText,
                      { color: activeRole === 'agent' ? (isDark ? '#7AA0C4' : '#2563EB') : '#00B4D8' },
                    ]}
                  >
                    {activeRole === 'agent' ? 'AGENT' : 'NORMAL USER'}
                  </Text>
                </View>
              ) : null}
            </View>

            <View
              style={[
                s.roleTabsRow,
                {
                  backgroundColor: isDark ? 'rgba(15,23,42,0.85)' : '#F1F5F9',
                  borderColor: isDark ? 'rgba(255,255,255,0.08)' : '#E2E8F0',
                },
              ]}
            >
              <Pressable
                style={[
                  s.roleTab,
                  activeRole === 'agent' && s.roleTabActive,
                  activeRole === 'agent' && { backgroundColor: isDark ? '#1d4c7d' : '#2563EB', shadowColor: '#2563EB' },
                ]}
                onPress={() => {
                  setActiveRole('agent');
                  setLocalErr(null);
                }}
              >
                <Ionicons
                  name="briefcase"
                  size={15}
                  color={activeRole === 'agent' ? '#FFFFFF' : isDark ? '#94A3B8' : '#64748B'}
                  style={{ marginRight: 6 }}
                />
                <Text
                  style={[
                    s.roleTabText,
                    {
                      color: activeRole === 'agent' ? '#FFFFFF' : isDark ? '#94A3B8' : '#475569',
                      fontWeight: activeRole === 'agent' ? '800' : '600',
                    },
                  ]}
                >
                  Travel Agent
                </Text>
              </Pressable>

              <Pressable
                style={[
                  s.roleTab,
                  activeRole === 'user' && s.roleTabActive,
                  activeRole === 'user' && { backgroundColor: isDark ? '#1d4c7d' : '#2563EB', shadowColor: '#2563EB' },
                ]}
                onPress={() => {
                  setActiveRole('user');
                  setLocalErr(null);
                }}
              >
                <Ionicons
                  name="person"
                  size={15}
                  color={activeRole === 'user' ? '#FFFFFF' : isDark ? '#94A3B8' : '#64748B'}
                  style={{ marginRight: 6 }}
                />
                <Text
                  style={[
                    s.roleTabText,
                    {
                      color: activeRole === 'user' ? '#FFFFFF' : isDark ? '#94A3B8' : '#475569',
                      fontWeight: activeRole === 'user' ? '800' : '600',
                    },
                  ]}
                >
                  Normal User
                </Text>
              </Pressable>
            </View>

            <Text style={[s.roleSubtext, { color: isDark ? '#64748B' : '#64748B' }]}>
              {activeRole === 'agent'
                ? '💼 Agent Portal: Curate, manage & publish client itineraries'
                : activeRole === 'user'
                ? '🌍 Traveler Portal: Explore destinations, plan with AI & join trips'
                : '👆 Select Travel Agent or Normal User to proceed'}
            </Text>
          </View>

          {/* Segmented Tab Switch */}
          <View
            style={[
              s.segmented,
              {
                backgroundColor: isDark ? 'rgba(15,23,42,0.8)' : '#F1F5F9',
                borderColor: isDark ? 'rgba(255,255,255,0.07)' : '#E2E8F0',
              },
            ]}
          >
            <Pressable
              style={[
                s.segment,
                activeTab === 'signin' && [
                  s.segmentActive,
                  { backgroundColor: isDark ? '#1d4c7d' : '#2563EB' },
                ],
              ]}
              onPress={() => switchTab('signin')}
            >
              <Text style={[s.segmentText, { color: activeTab === 'signin' ? '#fff' : (isDark ? '#94A3B8' : '#475569') }]}>
                Sign In
              </Text>
            </Pressable>
            <Pressable
              style={[
                s.segment,
                activeTab === 'signup' && [
                  s.segmentActive,
                  { backgroundColor: isDark ? '#1d4c7d' : '#2563EB' },
                ],
              ]}
              onPress={() => switchTab('signup')}
            >
              <Text style={[s.segmentText, { color: activeTab === 'signup' ? '#fff' : (isDark ? '#94A3B8' : '#475569') }]}>
                Create Account
              </Text>
            </Pressable>
          </View>

          {/* Error Banner */}
          {displayError ? (
            <View style={s.errorBox}>
              <Ionicons name="alert-circle" size={17} color="#EF4444" />
              <Text style={s.errorText}>{displayError}</Text>
            </View>
          ) : null}

          {/* Info / Success Banner */}
          {displayInfo ? (
            <View style={s.infoBox}>
              <Ionicons name="mail" size={17} color="#38BDF8" />
              <Text style={s.infoText}>{displayInfo}</Text>
            </View>
          ) : null}

          {/* ──────────────── SIGN IN FORM ──────────────── */}
          {activeTab === 'signin' && (
            <View style={s.formCard}>
              <SectionHeader title="Credential Setup" isDark={isDark} />

              <FieldLabel text="EMAIL ADDRESS" isDark={isDark} />
              <TextInput
                style={[
                  s.input,
                  {
                    backgroundColor: isDark ? 'rgba(15,23,42,0.7)' : '#FFFFFF',
                    borderColor: isDark ? '#1E2D4A' : '#CBD5E1',
                    color: isDark ? '#F1F5F9' : '#0F172A',
                  },
                ]}
                placeholder="shreyas.tokyo@gmail.com"
                placeholderTextColor={isDark ? '#64748B' : '#94A3B8'}
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
                autoCorrect={false}
                returnKeyType="next"
              />

              <View style={{ height: 12 }} />

              <FieldLabel
                text="PASSWORD"
                isDark={isDark}
                right={
                  <Pressable onPress={() => {
                    setLocalErr(null);
                    setLocalErr('Password reset: Supabase will email you a magic link if this email exists.');
                  }}>
                    <Text style={[s.forgotText, { color: isDark ? '#7AA0C4' : '#2563EB' }]}>Forgot Password?</Text>
                  </Pressable>
                }
              />
              <View
                style={[
                  s.pwWrap,
                  {
                    backgroundColor: isDark ? 'rgba(15,23,42,0.7)' : '#FFFFFF',
                    borderColor: isDark ? '#1E2D4A' : '#CBD5E1',
                  },
                ]}
              >
                <TextInput
                  style={[
                    s.input,
                    s.pwInput,
                    {
                      backgroundColor: 'transparent',
                      borderColor: 'transparent',
                      color: isDark ? '#F1F5F9' : '#0F172A',
                    },
                  ]}
                  placeholder="••••••••"
                  placeholderTextColor={isDark ? '#64748B' : '#94A3B8'}
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPw}
                  autoCapitalize="none"
                  returnKeyType="done"
                  onSubmitEditing={handleSignIn}
                />
                <Pressable style={s.eyeBtn} onPress={() => setShowPw((v) => !v)}>
                  <Ionicons name={showPw ? 'eye-off-outline' : 'eye-outline'} size={19} color={isDark ? '#64748B' : '#94A3B8'} />
                </Pressable>
              </View>

              <View style={{ height: 18 }} />

              {/* Sign In Button */}
              <Pressable
                style={[
                  s.primaryBtn,
                  {
                    backgroundColor: isDark ? '#1d4c7d' : '#2563EB',
                    shadowColor: isDark ? '#1d4c7d' : '#2563EB',
                  },
                  loading && s.btnDisabled,
                ]}
                onPress={handleSignIn}
                disabled={loading}
              >
                {loading ? (
                  <ActivityIndicator color="white" size="small" />
                ) : (
                  <View style={s.btnRow}>
                    <Text style={s.primaryBtnText}>Sign In</Text>
                    <Ionicons name="arrow-forward-outline" size={18} color="white" style={{ marginLeft: 6 }} />
                  </View>
                )}
              </Pressable>

              {/* Divider */}
              <View style={s.divRow}>
                <View style={[s.divLine, { backgroundColor: isDark ? 'rgba(255,255,255,0.07)' : '#E2E8F0' }]} />
                <Text style={[s.divText, { color: isDark ? '#64748B' : '#94A3B8' }]}>OR QUICK ACCESS</Text>
                <View style={[s.divLine, { backgroundColor: isDark ? 'rgba(255,255,255,0.07)' : '#E2E8F0' }]} />
              </View>

              {/* Demo Button */}
              <Pressable
                style={[
                  s.ghostBtn,
                  {
                    backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : '#FFFFFF',
                    borderColor: isDark ? 'rgba(255,255,255,0.1)' : '#E2E8F0',
                  },
                ]}
                onPress={() => {
                  if (!activeRole) {
                    setActiveRole('user');
                  }
                  demoLogin();
                  router.replace('/(tabs)' as any);
                }}
              >
                <Ionicons name="sparkles" size={15} color={Colors.gold} style={{ marginRight: 8 }} />
                <Text style={[s.ghostBtnText, { color: isDark ? '#E2E8F0' : '#1E293B' }]}>Explore in Demo Mode</Text>
              </Pressable>
            </View>
          )}

          {/* ──────────────── CREATE ACCOUNT FORM ──────────────── */}
          {activeTab === 'signup' && (
            <View style={s.formCard}>
              <SectionHeader title="Personal Information" isDark={isDark} />

              <FieldLabel text="USERNAME" isDark={isDark} />
              <TextInput
                style={[
                  s.input,
                  {
                    backgroundColor: isDark ? 'rgba(15,23,42,0.7)' : '#FFFFFF',
                    borderColor: isDark ? '#1E2D4A' : '#CBD5E1',
                    color: isDark ? '#F1F5F9' : '#0F172A',
                  },
                ]}
                placeholder="shreyas"
                placeholderTextColor={isDark ? '#64748B' : '#94A3B8'}
                value={username}
                onChangeText={setUsername}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="next"
              />

              <View style={{ height: 14 }} />

              <FieldLabel text="EMAIL ADDRESS" isDark={isDark} />
              <TextInput
                style={[
                  s.input,
                  {
                    backgroundColor: isDark ? 'rgba(15,23,42,0.7)' : '#FFFFFF',
                    borderColor: isDark ? '#1E2D4A' : '#CBD5E1',
                    color: isDark ? '#F1F5F9' : '#0F172A',
                  },
                ]}
                placeholder="shreyas.tokyo@gmail.com"
                placeholderTextColor={isDark ? '#64748B' : '#94A3B8'}
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
                autoCorrect={false}
                returnKeyType="next"
              />

              <SectionHeader title="Credential Setup" isDark={isDark} />

              <FieldLabel text="PASSWORD" isDark={isDark} />
              <View
                style={[
                  s.pwWrap,
                  {
                    backgroundColor: isDark ? 'rgba(15,23,42,0.7)' : '#FFFFFF',
                    borderColor: isDark ? '#1E2D4A' : '#CBD5E1',
                  },
                ]}
              >
                <TextInput
                  style={[
                    s.input,
                    s.pwInput,
                    {
                      backgroundColor: 'transparent',
                      borderColor: 'transparent',
                      color: isDark ? '#F1F5F9' : '#0F172A',
                    },
                  ]}
                  placeholder="Min 6 characters"
                  placeholderTextColor={isDark ? '#64748B' : '#94A3B8'}
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPw}
                  autoCapitalize="none"
                  returnKeyType="next"
                />
                <Pressable style={s.eyeBtn} onPress={() => setShowPw((v) => !v)}>
                  <Ionicons name={showPw ? 'eye-off-outline' : 'eye-outline'} size={19} color={isDark ? '#64748B' : '#94A3B8'} />
                </Pressable>
              </View>

              <View style={{ height: 14 }} />

              <FieldLabel text="CONFIRM PASSWORD" isDark={isDark} />
              <View
                style={[
                  s.pwWrap,
                  {
                    backgroundColor: isDark ? 'rgba(15,23,42,0.7)' : '#FFFFFF',
                    borderColor: isDark ? '#1E2D4A' : '#CBD5E1',
                  },
                ]}
              >
                <TextInput
                  style={[
                    s.input,
                    s.pwInput,
                    {
                      backgroundColor: 'transparent',
                      borderColor: 'transparent',
                      color: isDark ? '#F1F5F9' : '#0F172A',
                    },
                  ]}
                  placeholder="••••••••"
                  placeholderTextColor={isDark ? '#64748B' : '#94A3B8'}
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  secureTextEntry={!showCfPw}
                  autoCapitalize="none"
                  returnKeyType="done"
                  onSubmitEditing={handleSignUp}
                />
                <Pressable style={s.eyeBtn} onPress={() => setShowCfPw((v) => !v)}>
                  <Ionicons name={showCfPw ? 'eye-off-outline' : 'eye-outline'} size={19} color={isDark ? '#64748B' : '#94A3B8'} />
                </Pressable>
              </View>

              <View style={{ height: 24 }} />

              {/* Register Button */}
              <Pressable
                style={[
                  s.primaryBtn,
                  {
                    backgroundColor: isDark ? '#1d4c7d' : '#2563EB',
                    shadowColor: isDark ? '#1d4c7d' : '#2563EB',
                  },
                  loading && s.btnDisabled,
                ]}
                onPress={handleSignUp}
                disabled={loading}
              >
                {loading ? (
                  <ActivityIndicator color="white" size="small" />
                ) : (
                  <View style={s.btnRow}>
                    <Text style={s.primaryBtnText}>Create Account</Text>
                    <Ionicons name="arrow-forward-outline" size={18} color="white" style={{ marginLeft: 6 }} />
                  </View>
                )}
              </Pressable>

              {/* Divider + Demo */}
              <View style={s.divRow}>
                <View style={[s.divLine, { backgroundColor: isDark ? 'rgba(255,255,255,0.07)' : '#E2E8F0' }]} />
                <Text style={[s.divText, { color: isDark ? '#64748B' : '#94A3B8' }]}>OR QUICK ACCESS</Text>
                <View style={[s.divLine, { backgroundColor: isDark ? 'rgba(255,255,255,0.07)' : '#E2E8F0' }]} />
              </View>

              {/* Demo Button */}
              <Pressable
                style={[
                  s.ghostBtn,
                  {
                    backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : '#FFFFFF',
                    borderColor: isDark ? 'rgba(255,255,255,0.1)' : '#E2E8F0',
                  },
                ]}
                onPress={() => {
                  if (!activeRole) {
                    setActiveRole('user');
                  }
                  demoLogin();
                  router.replace('/(tabs)' as any);
                }}
              >
                <Ionicons name="sparkles" size={15} color={Colors.gold} style={{ marginRight: 8 }} />
                <Text style={[s.ghostBtnText, { color: isDark ? '#E2E8F0' : '#1E293B' }]}>Explore in Demo Mode</Text>
              </Pressable>
            </View>
          )}

        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  container: { flex: 1 },
  scroll: { flexGrow: 1, paddingHorizontal: 24 },
  topBar: { flexDirection: 'row', marginBottom: 10 },
  iconBtn: {
    width: 38, height: 38, borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)',
    justifyContent: 'center', alignItems: 'center',
  },

  // Brand
  brand: { alignItems: 'center', marginBottom: 20 },
  logoBadge: {
    width: 58, height: 58, borderRadius: 18,
    backgroundColor: '#1d4c7d',
    justifyContent: 'center', alignItems: 'center',
    marginBottom: 14,
    shadowColor: '#1d4c7d', shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35, shadowRadius: 12, elevation: 6,
  },
  brandName: { fontSize: 26, fontWeight: '900', letterSpacing: -0.6, marginBottom: 4 },
  brandSub: { fontSize: 12, fontWeight: '600' },

  // Role Selector
  roleSelectorContainer: {
    marginBottom: 16,
  },
  roleHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  roleSelectHeading: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.3,
  },
  activeRoleBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    borderWidth: 1,
  },
  activeRoleBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  roleTabsRow: {
    flexDirection: 'row',
    borderRadius: 14,
    padding: 4,
    borderWidth: 1,
  },
  roleTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 10,
  },
  roleTabActive: {
    backgroundColor: '#1d4c7d',
    shadowColor: '#1d4c7d',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 2,
  },
  roleTabText: {
    fontSize: 13,
  },
  roleSubtext: {
    fontSize: 11,
    fontWeight: '500',
    marginTop: 6,
    textAlign: 'center',
  },

  // Segmented
  segmented: {
    flexDirection: 'row', borderRadius: 14, padding: 4, marginBottom: 16,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.07)',
  },
  segment: { flex: 1, paddingVertical: 12, borderRadius: 10, alignItems: 'center' },
  segmentActive: { backgroundColor: '#1d4c7d' },
  segmentText: { fontSize: 13, fontWeight: '700' },

  // Banners
  errorBox: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: 'rgba(239,68,68,0.12)',
    borderWidth: 1, borderColor: 'rgba(239,68,68,0.5)',
    borderRadius: 12, padding: 12, marginBottom: 12,
  },
  errorText: { color: '#EF4444', fontSize: 13, fontWeight: '600', flex: 1 },
  infoBox: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: 'rgba(29,76,125,0.16)',
    borderWidth: 1, borderColor: 'rgba(29,76,125,0.35)',
    borderRadius: 12, padding: 12, marginBottom: 12,
  },
  infoText: { color: '#7AA0C4', fontSize: 13, fontWeight: '600', flex: 1 },

  // Form
  formCard: { marginBottom: 20 },
  input: {
    height: 50, borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 16, fontSize: 14, fontWeight: '500',
  },
  pwWrap: {
    flexDirection: 'row', alignItems: 'center',
    height: 50, borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 16,
  },
  pwInput: {
    flex: 1, height: '100%', borderWidth: 0, backgroundColor: 'transparent', paddingHorizontal: 0,
  },
  eyeBtn: { padding: 4 },
  forgotText: { fontSize: 11, fontWeight: '700' },

  // Buttons
  primaryBtn: {
    height: 52, borderRadius: 14, backgroundColor: '#1d4c7d',
    justifyContent: 'center', alignItems: 'center',
    shadowColor: '#1d4c7d', shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3, shadowRadius: 8, elevation: 4,
  },
  btnDisabled: { opacity: 0.65 },
  btnRow: { flexDirection: 'row', alignItems: 'center' },
  primaryBtnText: { color: 'white', fontSize: 15, fontWeight: '800', letterSpacing: 0.3 },

  // Divider
  divRow: { flexDirection: 'row', alignItems: 'center', marginVertical: 14 },
  divLine: { flex: 1, height: 1, backgroundColor: 'rgba(255,255,255,0.07)' },
  divText: { color: '#64748B', fontSize: 9.5, fontWeight: '800', letterSpacing: 1.4, paddingHorizontal: 12 },

  // Ghost / Demo Button
  ghostBtn: {
    height: 46, borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)',
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center',
  },
  ghostBtnText: { color: '#E2E8F0', fontSize: 13, fontWeight: '700' },
});
