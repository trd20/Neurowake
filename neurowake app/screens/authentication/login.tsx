import React, { useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useAuth } from '../../contexts/AuthContext';
import { LoginForm } from '../../components/builtComponents';
import { useColor } from '../../hooks/useColor';


export default function Login() {
  const navigation = useNavigation();
  const { signIn } = useAuth();
  const [loading, setLoading] = useState(false);
  const backgroundColor = useColor('background');

  const handleLogin = async (email: string, password: string) => {
    setLoading(true);
    try {
      await signIn(email, password);
    } catch (error) {
      // Error is handled by the LoginForm component
      throw error;
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={dynamicStyles(backgroundColor).container}>
      <LoginForm
        onSubmit={handleLogin}
        onNavigateToRegister={() => navigation.navigate('Register' as never)}
        onNavigateToForgotPassword={() => navigation.navigate('ForgotPassword' as never)}
        loading={loading}
        style={styles.form}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  form: {
    maxWidth: 400,
    alignSelf: 'center',
    width: '100%',
  },
});

const dynamicStyles = (backgroundColor: string) => ({
  container: {
    ...styles.container,
    backgroundColor,
  },
});
