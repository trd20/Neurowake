import React, { useState } from 'react';
import { View, StyleSheet, ViewStyle } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useAuth } from '../../contexts/AuthContext';
import { RegisterForm } from '../../components/builtComponents';
import { useToast } from '../../components/ui/toast';
import { useColor } from '../../hooks/useColor';

export default function Register() {
  const navigation = useNavigation();
  const { signUp } = useAuth();
  const [loading, setLoading] = useState(false);
  const { success: showSuccessToast } = useToast();
  const backgroundColor = useColor('background');

  const handleRegister = async (email: string, password: string, fullName: string) => {
    setLoading(true);
    try {
      await signUp(email, password, fullName);
      showSuccessToast('Account created!', 'Please check your email to verify your account');
    } catch (error) {
      // Error is handled by the RegisterForm component
      throw error;
    } finally {
      setLoading(false);
    }
  };

  return (
      <View style={dynamicStyles(backgroundColor).container as ViewStyle}>
      <RegisterForm
        onSubmit={handleRegister}
        onNavigateToLogin={() => navigation.goBack()}
        loading={loading}
        style={styles.form}
      />
    </View>
  );
}

const dynamicStyles = (backgroundColor: string) => ({
  container: {
    flex: 1,
    justifyContent: 'center',
    backgroundColor,
    paddingHorizontal: 24,
  },
});

const styles = StyleSheet.create({
  form: {
    maxWidth: 400,
    alignSelf: 'center',
    width: '100%',
  },
});
