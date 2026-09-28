import React, { useMemo } from 'react';
import { View, StyleSheet, Platform, Text } from 'react-native';
import { WebView } from 'react-native-webview';
import { TripMemberLocationDto } from '../../services/tripApi';

interface OpenStreetMapViewerProps {
  locations: TripMemberLocationDto[];
  currentUserId?: string;
  height?: number;
  isDark?: boolean;
}

/**
 * Formats a location's UpdatedAt timestamp into relative freshness text.
 * Clarifies that this is the member's last shared location.
 */
function formatRelativeTime(isoString: string): string {
  try {
    const date = new Date(isoString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);

    if (diffMins < 1) return 'Updated just now';
    if (diffMins === 1) return 'Updated 1 min ago';
    if (diffMins < 60) return `Updated ${diffMins} min ago`;

    const diffHours = Math.floor(diffMins / 60);
    if (diffHours === 1) return 'Updated 1 hr ago';
    if (diffHours < 24) return `Updated ${diffHours} hrs ago`;

    return `Updated on ${date.toLocaleDateString()}`;
  } catch {
    return 'Updated recently';
  }
}

/**
 * Escapes strings for safe injection into the Leaflet HTML script.
 */
function safeJson(val: any): string {
  return JSON.stringify(val).replace(/</g, '\\u003c');
}

/**
 * Free OpenStreetMap map solution using Leaflet.
 * Complies with OpenStreetMap tile attribution guidelines.
 * Displays "© OpenStreetMap contributors" prominently.
 */
export function OpenStreetMapViewer({
  locations,
  currentUserId,
  height = 300,
  isDark = true,
}: OpenStreetMapViewerProps) {
  const htmlContent = useMemo(() => {
    const serializedLocations = locations.map((loc) => ({
      id: loc.id,
      latitude: loc.latitude,
      longitude: loc.longitude,
      fullName: loc.fullName || loc.userName || 'Member',
      userName: loc.userName,
      isCurrentUser: loc.userId === currentUserId || loc.isCurrentUser,
      timeText: formatRelativeTime(loc.updatedAt),
    }));

    const bgColor = isDark ? '#080D1A' : '#F4F3F8';
    const cardBg = isDark ? '#131A2D' : '#FFFFFF';
    const textColor = isDark ? '#FFFFFF' : '#0A1628';
    const subtextColor = isDark ? '#94A3B8' : '#64748B';
    const borderColor = isDark ? '#1E2D4A' : '#E2E8F0';

    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=" crossorigin="" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body, #map { width: 100%; height: 100%; background: ${bgColor}; overflow: hidden; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
    .custom-pin {
      display: flex;
      align-items: center;
      justify-content: center;
      border-radius: 50%;
      color: white;
      font-weight: 700;
      font-size: 13px;
      box-shadow: 0 4px 10px rgba(0,0,0,0.5);
      border: 2px solid #ffffff;
      text-align: center;
    }
    .user-pin { background: linear-gradient(135deg, #0EA5E9, #0284C7); }
    .member-pin { background: linear-gradient(135deg, #10B981, #059669); }
    .leaflet-popup-content-wrapper {
      background: ${cardBg};
      color: ${textColor};
      border-radius: 12px;
      border: 1px solid ${borderColor};
      box-shadow: 0 8px 24px rgba(0,0,0,0.4);
    }
    .leaflet-popup-content { margin: 12px 14px; line-height: 1.4; }
    .leaflet-popup-tip { background: ${cardBg}; }
    .popup-title { font-weight: 700; font-size: 14px; margin-bottom: 3px; display: flex; align-items: center; gap: 6px; }
    .popup-time { font-size: 12px; color: ${subtextColor}; margin-bottom: 4px; }
    .popup-badge { font-size: 10px; color: #0EA5E9; background: rgba(14, 165, 233, 0.15); padding: 2px 6px; border-radius: 4px; font-weight: 600; display: inline-block; margin-bottom: 4px; }
    .popup-note { font-size: 10px; color: #64748B; font-style: italic; }
    .leaflet-control-attribution {
      background: rgba(8, 13, 26, 0.85) !important;
      color: #94A3B8 !important;
      font-size: 10px !important;
      padding: 2px 8px !important;
      border-radius: 4px 0 0 0 !important;
    }
    .leaflet-control-attribution a { color: #0EA5E9 !important; text-decoration: none; }
  </style>
</head>
<body>
  <div id="map"></div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" integrity="sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=" crossorigin=""></script>
  <script>
    var locations = ${safeJson(serializedLocations)};
    var map = L.map('map', {
      zoomControl: true,
      attributionControl: true
    });

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>'
    }).addTo(map);

    if (!locations || locations.length === 0) {
      map.setView([20.5937, 78.9629], 5);
    } else {
      var bounds = [];
      locations.forEach(function(loc) {
        var latlng = [loc.latitude, loc.longitude];
        bounds.push(latlng);
        var pinClass = loc.isCurrentUser ? 'user-pin' : 'member-pin';
        var initial = (loc.fullName || loc.userName || 'M').charAt(0).toUpperCase();
        var iconHtml = loc.isCurrentUser ? '★' : initial;

        var markerIcon = L.divIcon({
          className: 'custom-pin ' + pinClass,
          html: iconHtml,
          iconSize: [32, 32],
          iconAnchor: [16, 16],
          popupAnchor: [0, -16]
        });

        var marker = L.marker(latlng, { icon: markerIcon }).addTo(map);
        var title = loc.isCurrentUser ? '📍 You (' + loc.fullName + ')' : '👤 ' + loc.fullName;
        var popupHtml = '<div class="popup-title">' + title + '</div>'
          + (loc.isCurrentUser ? '<div class="popup-badge">Your Location</div>' : '')
          + '<div class="popup-time">🕒 ' + loc.timeText + '</div>'
          + '<div class="popup-note">Last shared location (not live position)</div>';

        marker.bindPopup(popupHtml);
      });

      if (bounds.length === 1) {
        map.setView(bounds[0], 14);
      } else {
        map.fitBounds(bounds, { padding: [50, 50], maxZoom: 16 });
      }
    }
  </script>
</body>
</html>`;
  }, [locations, currentUserId, isDark]);

  return (
    <View style={[styles.container, { height }]}>
      {Platform.OS === 'web' ? (
        // Web rendering via iframe for 100% universal compatibility
        // @ts-ignore
        <iframe
          srcDoc={htmlContent}
          style={{
            width: '100%',
            height: '100%',
            border: 'none',
            borderRadius: 12,
            backgroundColor: isDark ? '#080D1A' : '#F4F3F8',
          }}
          title="Trip Members Location Map"
        />
      ) : (
        // Native rendering via react-native-webview
        <WebView
          source={{ html: htmlContent }}
          originWhitelist={['*']}
          style={styles.webview}
          scrollEnabled={false}
          javaScriptEnabled={true}
          domStorageEnabled={true}
        />
      )}

      {/* Prominent OpenStreetMap Attribution Banner */}
      <View style={styles.attributionBar}>
        <Text style={styles.attributionText}>
          Map data © OpenStreetMap contributors
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    borderRadius: 14,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#080D1A',
    borderWidth: 1,
    borderColor: '#1E2D4A',
  },
  webview: {
    flex: 1,
    backgroundColor: '#080D1A',
  },
  attributionBar: {
    position: 'absolute',
    bottom: 4,
    left: 8,
    backgroundColor: 'rgba(8, 13, 26, 0.85)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  attributionText: {
    color: '#94A3B8',
    fontSize: 10,
    fontWeight: '500',
  },
});
