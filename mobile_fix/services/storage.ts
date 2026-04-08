import AsyncStorage from '@react-native-async-storage/async-storage';

// Memory fallback in case native storage fails in Expo Go
const memoryStorage: Record<string, string> = {};

const storage = {
  getItem: async (key: string): Promise<string | null> => {
    try {
      const value = await AsyncStorage.getItem(key);
      return value !== null ? value : memoryStorage[key] || null;
    } catch (e) {
      console.warn('AsyncStorage failure, using memory fallback:', key);
      return memoryStorage[key] || null;
    }
  },
  setItem: async (key: string, value: string): Promise<void> => {
    try {
      await AsyncStorage.setItem(key, value);
    } catch (e) {
      console.warn('AsyncStorage failure, setting in memory:', key);
    }
    memoryStorage[key] = value;
  },
  removeItem: async (key: string): Promise<void> => {
    try {
      await AsyncStorage.removeItem(key);
    } catch (e) {}
    delete memoryStorage[key];
  },
  clear: async (): Promise<void> => {
    try {
      await AsyncStorage.clear();
    } catch (e) {}
    Object.keys(memoryStorage).forEach(key => delete memoryStorage[key]);
  }
};

export default storage;
