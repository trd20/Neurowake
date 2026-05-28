import React, { useMemo } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { View, StyleSheet } from 'react-native';
import { useAuth } from '../contexts/AuthContext';
import { Spinner } from '../components/ui/spinner';
import AuthNavigator from './AuthNavigator';
import AppNavigator from './AppNavigator';

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#000',
  },
});

// Memoize navigators to prevent recreation
const MemoizedAuthNavigator = React.memo(AuthNavigator);
const MemoizedAppNavigator = React.memo(AppNavigator);

export default function RootNavigator() {
  const { isAuthenticated, loading } = useAuth();

  // Memoize the active navigator to prevent unnecessary re-creation
  const ActiveNavigator = useMemo(
    () => (isAuthenticated ? <MemoizedAppNavigator /> : <MemoizedAuthNavigator />),
    [isAuthenticated]
  );

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <Spinner size="lg" />
      </View>
    );
  }

  return (
    <NavigationContainer>
      {ActiveNavigator}
    </NavigationContainer>
  );
}