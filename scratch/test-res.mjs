// Test resolution logic
const envUrl = 'http://192.168.0.193:5013';

function testResolution(mockEnv) {
  const url = mockEnv?.EXPO_PUBLIC_API_URL?.trim();
  if (url) {
    return url.replace(/\/+$/, '');
  }
  return 'http://192.168.0.193:5013';
}

console.log('Test with .env present:', testResolution({ EXPO_PUBLIC_API_URL: 'http://192.168.0.193:5013' }));
console.log('Test with .env empty:', testResolution({}));
