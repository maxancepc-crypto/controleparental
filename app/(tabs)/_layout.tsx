import { Tabs } from 'expo-router';
import {
  LayoutDashboard,
  Users,
  Clock,
  Settings,
  ShieldCheck,
  MessageSquare,
} from 'lucide-react-native';
import { useAuth } from '@/lib/auth-context';
import { Colors } from '@/lib/theme';

export default function TabLayout() {
  const { profile } = useAuth();
  const isParent = profile?.role === 'parent';

  if (isParent) {
    return (
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: Colors.primary[600],
          tabBarInactiveTintColor: Colors.neutral[400],
          tabBarStyle: {
            borderTopColor: Colors.neutral[200],
            backgroundColor: Colors.neutral[0],
            paddingBottom: 4,
            paddingTop: 4,
          },
          tabBarLabelStyle: {
            fontSize: 12,
            fontWeight: '500',
          },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: 'Accueil',
            tabBarIcon: ({ color }) => <LayoutDashboard size={24} color={color} strokeWidth={2} />,
          }}
        />
        <Tabs.Screen
          name="children"
          options={{
            title: 'Enfants',
            tabBarIcon: ({ color }) => <Users size={24} color={color} strokeWidth={2} />,
          }}
        />
        <Tabs.Screen
          name="requests"
          options={{
            title: 'Demandes',
            tabBarIcon: ({ color }) => <MessageSquare size={24} color={color} strokeWidth={2} />,
          }}
        />
        <Tabs.Screen
          name="settings"
          options={{
            title: 'Réglages',
            tabBarIcon: ({ color }) => <Settings size={24} color={color} strokeWidth={2} />,
          }}
        />
      </Tabs>
    );
  }

  // Child tabs
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: Colors.primary[600],
        tabBarInactiveTintColor: Colors.neutral[400],
        tabBarStyle: {
          borderTopColor: Colors.neutral[200],
          backgroundColor: Colors.neutral[0],
          paddingBottom: 4,
          paddingTop: 4,
        },
        tabBarLabelStyle: {
          fontSize: 12,
          fontWeight: '500',
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Accueil',
          tabBarIcon: ({ color }) => <ShieldCheck size={24} color={color} strokeWidth={2} />,
        }}
      />
      <Tabs.Screen
        name="usage"
        options={{
          title: 'Mon temps',
          tabBarIcon: ({ color }) => <Clock size={24} color={color} strokeWidth={2} />,
        }}
      />
      <Tabs.Screen
        name="requests"
        options={{
          title: 'Demandes',
          tabBarIcon: ({ color }) => <MessageSquare size={24} color={color} strokeWidth={2} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Réglages',
          tabBarIcon: ({ color }) => <Settings size={24} color={color} strokeWidth={2} />,
        }}
      />
    </Tabs>
  );
}
