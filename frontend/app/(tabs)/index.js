import React, { useEffect, useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Switch,
  ScrollView,
  Dimensions,
  TouchableOpacity,
  Animated,
  StatusBar,
  SafeAreaView,
  Alert,
  TextInput,
  FlatList,
} from 'react-native';
import axios from 'axios';
import { LineChart } from 'react-native-chart-kit';
import { MaterialIcons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Webcam from 'react-webcam';
import FacialRecognitionScreen  from './Facial/Facial'


// Update these URLs to match your setup
const DJANGO_API_URL = "http://192.168.137.230:8000/api/sensor-data/";
const DJANGO_PASSWORD_URL = "http://192.168.137.230:8000/api/set-keypad-password/";
const DJANGO_RFID_URL = "http://192.168.137.230:8000/api/check-auth/";
const WS_URL = 'ws://192.168.137.141:81';
const screenWidth = Dimensions.get('window').width;

// Keypad Component
const KeypadComponent = ({ onPasswordSet, currentPassword }) => {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isEditing, setIsEditing] = useState(false);

  const keypadNumbers = [
    ['1', '2', '3'],
    ['4', '5', '6'],
    ['7', '8', '9'],
    ['C', '0', '⌫']
  ];

  const handleKeyPress = (key, isConfirm = false) => {
    const targetPassword = isConfirm ? confirmPassword : password;
    const setTargetPassword = isConfirm ? setConfirmPassword : setPassword;

    if (key === 'C') {
      setTargetPassword('');
    } else if (key === '⌫') {
      setTargetPassword(prev => prev.slice(0, -1));
    } else if (targetPassword.length < 8) {
      setTargetPassword(prev => prev + key);
    }
  };

  const handleSetPassword = async () => {
    if (password.length < 4) {
      Alert.alert('Error', 'Password must be at least 4 digits');
      return;
    }
    
    if (password !== confirmPassword) {
      Alert.alert('Error', 'Passwords do not match');
      return;
    }

    try {
      // Store locally
      await AsyncStorage.setItem('userPassword', password);
      
      // Send to Django backend
      await axios.post(DJANGO_PASSWORD_URL, {
         code: password, // ✅ now backend will receive 'code'
          created_at: new Date().toISOString(),
          is_active: true
});

      onPasswordSet(password);
      setPassword('');
      setConfirmPassword('');
      setIsEditing(false);
      Alert.alert('Success', 'Password set successfully!');
    } catch (error) {
      console.error('Error setting password:', error);
      Alert.alert('Error', 'Failed to set password. Please try again.');
    }
  };

  const renderKeypad = (isConfirm = false) => (
    <View style={styles.keypadContainer}>
      {keypadNumbers.map((row, rowIndex) => (
        <View key={rowIndex} style={styles.keypadRow}>
          {row.map((key) => (
            <TouchableOpacity
              key={key}
              style={[
                styles.keypadButton,
                key === 'C' && styles.clearButton,
                key === '⌫' && styles.backButton
              ]}
              onPress={() => handleKeyPress(key, isConfirm)}
            >
              <Text style={[
                styles.keypadButtonText,
                (key === 'C' || key === '⌫') && styles.specialKeyText
              ]}>
                {key}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      ))}
    </View>
  );

  return (
    <View style={styles.passwordContainer}>
      <View style={styles.passwordHeader}>
        <MaterialIcons name="security" size={32} color="#4775EA" />
        <Text style={styles.passwordTitle}>Security Settings</Text>
      </View>

      {currentPassword && !isEditing && (
        <View style={styles.currentPasswordContainer}>
          <Text style={styles.currentPasswordText}>Password is set</Text>
          <TouchableOpacity 
            style={styles.editButton}
            onPress={() => setIsEditing(true)}
          >
            <Text style={styles.editButtonText}>Change Password</Text>
          </TouchableOpacity>
        </View>
      )}

      {(!currentPassword || isEditing) && (
        <>
          <View style={styles.passwordInputContainer}>
            <View style={styles.passwordInputWrapper}>
              <Text style={styles.passwordLabel}>Enter New Password</Text>
              <View style={styles.passwordDisplay}>
                <Text style={styles.passwordText}>
                  {showPassword ? password : '•'.repeat(password.length)}
                </Text>
                <TouchableOpacity onPress={() => setShowPassword(!showPassword)}>
                  <MaterialIcons 
                    name={showPassword ? 'visibility-off' : 'visibility'} 
                    size={20} 
                    color="#666" 
                  />
                </TouchableOpacity>
              </View>
            </View>
            {renderKeypad(false)}
          </View>

          <View style={styles.passwordInputContainer}>
            <View style={styles.passwordInputWrapper}>
              <Text style={styles.passwordLabel}>Confirm Password</Text>
              <View style={styles.passwordDisplay}>
                <Text style={styles.passwordText}>
                  {showPassword ? confirmPassword : '•'.repeat(confirmPassword.length)}
                </Text>
              </View>
            </View>
            {renderKeypad(true)}
          </View>

          <View style={styles.passwordActions}>
            <TouchableOpacity 
              style={styles.setPasswordButton}
              onPress={handleSetPassword}
            >
              <Text style={styles.setPasswordButtonText}>Set Password</Text>
            </TouchableOpacity>
            
            {isEditing && (
              <TouchableOpacity 
                style={styles.cancelButton}
                onPress={() => {
                  setIsEditing(false);
                  setPassword('');
                  setConfirmPassword('');
                }}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
            )}
          </View>
        </>
      )}
    </View>
  );
};
// RFID Alerts Component
const RFIDComponent = ({ rfidLogs, onClearLogs }) => {
  const [filter, setFilter] = useState('all'); // 'all', 'granted', 'denied'

  const filteredLogs = rfidLogs.filter(log => {
    if (filter === 'all') return true;
    if (filter === 'granted') return log.status === 'access_granted';
    if (filter === 'denied') return log.status === 'access_denied';
    return true;
  });

  const renderLogItem = ({ item }) => (
    <View style={[
      styles.logItem,
      item.status === 'access_granted' ? styles.grantedLog : styles.deniedLog
    ]}>
      <View style={styles.logContent}>
        <MaterialIcons 
          name={item.status === 'access_granted' ? 'check-circle' : 'cancel'} 
          size={24} 
          color={item.status === 'access_granted' ? '#4CAF50' : '#f44336'} 
        />
        <View style={styles.logDetails}>
          <Text style={styles.logStatus}>
            {item.status === 'access_granted' ? 'Access Granted' : 'Access Denied'}
          </Text>
          <Text style={styles.logTime}>
            {new Date(item.timestamp).toLocaleString()}
          </Text>
          {item.rfid_id && (
            <Text style={styles.logRfid}>RFID: {item.rfid_id}</Text>
          )}
        </View>
      </View>
    </View>
  );

  return (
    <View style={styles.rfidContainer}>
      <View style={styles.rfidHeader}>
        <MaterialIcons name="nfc" size={32} color="#4775EA" />
        <Text style={styles.rfidTitle}>RFID Access Logs</Text>
        <TouchableOpacity onPress={onClearLogs}>
          <MaterialIcons name="clear-all" size={24} color="#666" />
        </TouchableOpacity>
      </View>

      <View style={styles.filterContainer}>
        <TouchableOpacity 
          style={[styles.filterButton, filter === 'all' && styles.activeFilter]}
          onPress={() => setFilter('all')}
        >
          <Text style={[styles.filterText, filter === 'all' && styles.activeFilterText]}>All</Text>
        </TouchableOpacity>
        
        <TouchableOpacity 
          style={[styles.filterButton, filter === 'granted' && styles.activeFilter]}
          onPress={() => setFilter('granted')}
        >
          <Text style={[styles.filterText, filter === 'granted' && styles.activeFilterText]}>Granted</Text>
        </TouchableOpacity>
        
        <TouchableOpacity 
          style={[styles.filterButton, filter === 'denied' && styles.activeFilter]}
          onPress={() => setFilter('denied')}
        >
          <Text style={[styles.filterText, filter === 'denied' && styles.activeFilterText]}>Denied</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.logsList}>
        {filteredLogs.length > 0 ? (
          <FlatList
            data={filteredLogs}
            renderItem={renderLogItem}
            keyExtractor={(item, index) => index.toString()}
            showsVerticalScrollIndicator={false}
            style={styles.flatList}
          />
        ) : (
          <View style={styles.noLogsContainer}>
            <MaterialIcons name="inbox" size={48} color="#ccc" />
            <Text style={styles.noLogsText}>No RFID logs yet</Text>
          </View>
        )}
      </View>
    </View>
  );
};

export default function App() {
  const [temperature, setTemperature] = useState(null);
  const [humidity, setHumidity] = useState(null);
  const [bulbOn, setBulbOn] = useState(false);
  const [historicalTemps, setHistoricalTemps] = useState([25, 26, 24, 25, 26]);
  const [historicalHumidity, setHistoricalHumidity] = useState([50, 52, 48, 51, 49]);
  const [historicalLabels, setHistoricalLabels] = useState(['-4', '-3', '-2', '-1', 'Now']);
  const [currentView, setCurrentView] = useState('dashboard');
  const [menuOpen, setMenuOpen] = useState(false);
  const [wsConnected, setWsConnected] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [loading, setLoading] = useState(true);
  const [userPassword, setUserPassword] = useState(null);
  const [rfidLogs, setRfidLogs] = useState([]);
  const [isListening, setIsListening] = useState(false);
  const [voiceCommand, setVoiceCommand] = useState('');
  const [speechRecognition, setSpeechRecognition] = useState(null);
 

  const slideAnim = useRef(new Animated.Value(-250)).current;
  const ws = useRef(null);
//speach recognition
  // Add this useEffect hook for speech recognition initialization
useEffect(() => {
  if (typeof window !== 'undefined') {
    
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    // Add this to your speech recognition useEffect
if (!('SpeechRecognition' in window) && 
    !('webkitSpeechRecognition' in window)) {
  Alert.alert("Error", "Voice commands not supported in this browser");
  return;
}
    if (SpeechRecognition) {
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'en-US';

      recognition.onresult = (event) => {
        const transcript = Array.from(event.results)
          .map(result => result[0])
          .map(result => result.transcript)
          .join('');
        
        setVoiceCommand(transcript);
        processVoiceCommand(transcript);
      };

      recognition.onerror = (event) => {
        console.error('Speech recognition error', event.error);
        setIsListening(false);
      };

      setSpeechRecognition(recognition);
    }
  }
}, []);
const renderFacialRecognition = () => (
  <View style={styles.facialContainer}>
    <Text style={styles.facialTitle}>Facial Recognition</Text>
    <TouchableOpacity style={styles.captureButton} onPress={pickImageAndSend}>
      <MaterialIcons name="camera-alt" size={32} color="#fff" />
      <Text style={styles.captureText}>Capture Face</Text>
    </TouchableOpacity>
  </View>
);
 

// Add this function to process voice commands
const processVoiceCommand = (command) => {
  const normalizedCommand = command.toLowerCase().trim();
  
  // Bulb control commands
  if (normalizedCommand.includes('turn on the light') || normalizedCommand.includes('light on')) {
    if (!bulbOn && ws.current && ws.current.readyState === WebSocket.OPEN) {
      ws.current.send("BULB_ON");
        console.log("Sending BULB_ON");
      setBulbOn(true);
      speak("Turning the light on");
    }
  } 
  else if (normalizedCommand.includes('turn off the light') || normalizedCommand.includes('light off')) {
    if (bulbOn && ws.current && ws.current.readyState === WebSocket.OPEN) {
      ws.current.send("BULB_OFF");
      setBulbOn(false);
      speak("Turning the light off");
    }
  }
  
  // Door control commands
  else if (normalizedCommand.includes('open the door')) {
    if (ws.current && ws.current.readyState === WebSocket.OPEN) {
      ws.current.send("GRANTED");
      speak("Opening the door");
    }
  }
  else if (normalizedCommand.includes('close the door')) {
    if (ws.current && ws.current.readyState === WebSocket.OPEN) {
      ws.current.send("DENIED  ");
      speak("Closing the door");
    }
  }
  
  // System control commands
  else if (normalizedCommand.includes('shutdown the system')) {
    if (ws.current && ws.current.readyState === WebSocket.OPEN) {
      ws.current.send("SYSTEM_SHUTDOWN");
      speak("Shutting down the system");
    }
  }
  else if (normalizedCommand.includes('restart the system')) {
    if (ws.current && ws.current.readyState === WebSocket.OPEN) {
      ws.current.send("SYSTEM_RESTART");
      speak("Restarting the system");
    }
  }
  
  // Status queries
  else if (normalizedCommand.includes('status') || normalizedCommand.includes('how are you')) {
    let statusMessage = `Current status: `;
    statusMessage += `Temperature is ${temperature} degrees, `;
    statusMessage += `humidity is ${humidity} percent. `;
    statusMessage += bulbOn ? "The light is on. " : "The light is off. ";
    statusMessage += wsConnected ? "System is connected. " : "System is disconnected. ";
    speak(statusMessage);
  }
  
  // Help command
  else if (normalizedCommand.includes('help')) {
    const helpMessage = "You can say: turn on the light, turn off the light, open the door, " +
      "close the door, shutdown the system, restart the system, or ask for status.";
    speak(helpMessage);
  }
};

// Add this function for text-to-speech
const speak = (text) => {
  if ('speechSynthesis' in window) {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.0;
    window.speechSynthesis.speak(utterance);
  }
};

// Add these functions to start/stop listening
const startListening = () => {
  if (speechRecognition) {
    speechRecognition.start();
    setIsListening(true);
    setVoiceCommand('Listening...');
    speak("I'm listening, what can I do for you?");
  }
};

const stopListening = () => {
  if (speechRecognition) {
    speechRecognition.stop();
    setIsListening(false);
    setVoiceCommand('');
  }
};

// Add this toggle function for the microphone button
const toggleListening = () => {
  if (isListening) {
    stopListening();
  } else {
    startListening();
  }
};
  // Load stored password on app start
  useEffect(() => {
    loadStoredPassword();
  }, []);

  const loadStoredPassword = async () => {
    try {
      const storedPassword = await AsyncStorage.getItem('userPassword');
      if (storedPassword) {
        setUserPassword(storedPassword);
      }
    } catch (error) {
      console.error('Error loading stored password:', error);
    }
  };

  // Connect to WebSocket for bulb control and RFID alerts
  useEffect(() => {
    connectWebSocket();
    return () => {
      if (ws.current) {
        ws.current.close();
      }
    };
  }, []);

  // Fetch sensor data from Django when the app loads
  useEffect(() => {
    fetchDataFromDjango();
    fetchRfidLogs();
    
    // Set up interval to fetch data every 10 seconds
    const interval = setInterval(() => {
      fetchDataFromDjango();
      fetchRfidLogs();
    }, 10000);
    
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    Animated.timing(slideAnim, {
      toValue: menuOpen ? 0 : -250,
      duration: 300,
      useNativeDriver: true,
    }).start();
  }, [menuOpen]);

  const connectWebSocket = () => {
    ws.current = new WebSocket(WS_URL);
  
    ws.current.onopen = () => {
      console.log('WebSocket connected');
      setWsConnected(true);
    };
  
    ws.current.onmessage = (e) => {
      try {
        const data = JSON.parse(e.data);
        console.log('WebSocket message received:', data);
        
        // Handle bulb status from WebSocket
        if (data.bulb !== undefined) {
          setBulbOn(data.bulb === "on");
        }
        
        // Handle RFID alerts
        if (data.rfid !== undefined) {
          const newLog = {
            status: data.rfid,
            timestamp: new Date().toISOString(),
            rfid_id: data.rfid_id || 'Unknown'
          };
          
          setRfidLogs(prev => [newLog, ...prev]);
          
          if (data.rfid === "access_granted") {
            Alert.alert("RFID Access", "✅ Access Granted", [
              { text: "OK", style: "default" }
            ]);
          } else if (data.rfid === "access_denied") {
            Alert.alert("RFID Access", "❌ Access Denied", [
              { text: "OK", style: "destructive" }
            ]);
          }
        }
      } catch (err) {
        console.error('WebSocket message error:', err);
      }
    };
  
    ws.current.onerror = (e) => {
      console.error('WebSocket error', e.message);
      setWsConnected(false);
    };
  
    ws.current.onclose = (e) => {
      console.log('WebSocket closed', e.code, e.reason);
      setWsConnected(false);
      // Attempt to reconnect after 5 seconds
      setTimeout(() => {
        connectWebSocket();
      }, 5000);
    };
  };

  // Fetch sensor data from Django backend
  const fetchDataFromDjango = async () => {
    try {
      setLoading(true);
      
      // Get latest data
      const latestResponse = await axios.get(`${DJANGO_API_URL}?limit=1`);
      
      // Get historical data (last 5 readings)
      const historyResponse = await axios.get(`${DJANGO_API_URL}?limit=5`);
      
      // Process latest data
      if (latestResponse.data.results && latestResponse.data.results.length > 0) {
        const latest = latestResponse.data.results[0];
        setTemperature(latest.temperature);
        setHumidity(latest.humidity);
        setLastUpdated(new Date(latest.timestamp));
      }
      
      // Process historical data
      if (historyResponse.data.results && historyResponse.data.results.length > 0) {
        const history = historyResponse.data.results.reverse(); // Newest last
        
        // Extract temperature and humidity values
        const temps = history.map(entry => entry.temperature);
        const humidities = history.map(entry => entry.humidity);
        
        // Create labels based on timestamps
        const labels = history.map((entry, index) => {
          if (index === history.length - 1) return 'Now';
          return `-${history.length - 1 - index}`;
        });
        
        setHistoricalTemps(temps);
        setHistoricalHumidity(humidities);
        setHistoricalLabels(labels);
      }
      
      setLoading(false);
    } catch (err) {
      console.error('Error fetching data from Django:', err);
      Alert.alert(
        'Connection Error',
        'Failed to fetch sensor data from the server.',
        [{ text: 'OK' }]
      );
      setLoading(false);
    }
  };

  // Fetch RFID logs from Django backend
  const fetchRfidLogs = async () => {
    try {
      const response = await axios.get(`${DJANGO_RFID_URL}?limit=20`);
      if (response.data.results) {
        setRfidLogs(response.data.results);
      }
    } catch (err) {
      console.error('Error fetching RFID logs:', err);
    }
  };

  // Clear RFID logs
  const clearRfidLogs = () => {
    Alert.alert(
      'Clear Logs',
      'Are you sure you want to clear all RFID logs?',
      [
        { text: 'Cancel', style: 'cancel' },
        { 
          text: 'Clear', 
          style: 'destructive',
          onPress: () => setRfidLogs([])
        }
      ]
    );
  };

  // Use WebSocket for bulb control only
  const toggleBulb = () => {
    if (ws.current && ws.current.readyState === WebSocket.OPEN) {
      // Send TOGGLE command to ESP32
      ws.current.send("TOGGLE");
      console.log("Sent TOGGLE command via WebSocket");
    } else {
      console.error("WebSocket not connected");
      Alert.alert(
        'Connection Error',
        'WebSocket not connected. Cannot control bulb.',
        [{ text: 'Reconnect', onPress: connectWebSocket }, { text: 'Cancel' }]
      );
    }
  };

  const toggleMenu = () => {
    setMenuOpen(prev => !prev);
  };
  
  const formatTimestamp = (date) => {
    if (!date) return 'Never';
    return date.toLocaleString();
  };

  const handlePasswordSet = (password) => {
    setUserPassword(password);
  };

  const renderVoiceControl = () => (
  <View style={styles.voiceControlContainer}>
    <Text style={styles.voiceControlTitle}>Voice Control</Text>
    
    <TouchableOpacity 
      style={[
        styles.voiceButton, 
        isListening && styles.voiceButtonActive
      ]}
      onPress={toggleListening}
    >
      <MaterialIcons 
        name={isListening ? 'mic-off' : 'mic'} 
        size={32} 
        color={isListening ? '#fff' : '#4775EA'} 
      />
      <Text style={styles.voiceButtonText}>
        {isListening ? 'Stop Listening' : 'Start Voice Control'}
      </Text>
    </TouchableOpacity>
    
    {voiceCommand && (
      <View style={styles.voiceCommandContainer}>
        <Text style={styles.voiceCommandLabel}>Command:</Text>
        <Text style={styles.voiceCommandText}>{voiceCommand}</Text>
      </View>
    )}
    
    <View style={styles.voiceCommandsHelp}>
      <Text style={styles.voiceCommandsHelpTitle}>Try saying:</Text>
      <Text style={styles.voiceCommandsHelpText}>• "Turn on the light"</Text>
      <Text style={styles.voiceCommandsHelpText}>• "Open the door"</Text>
      <Text style={styles.voiceCommandsHelpText}>• "Shutdown the system"</Text>
      <Text style={styles.voiceCommandsHelpText}>• "What's the status?"</Text>
      <Text style={styles.voiceCommandsHelpText}>• "Help"</Text>
    </View>
  </View>
);
  
  const renderDashboard = () => (
    <View style={styles.content}>
      <View style={styles.sensorContainer}>
        <View style={[styles.card, styles.temperatureCard]}>
          <View style={styles.cardHeader}>
            <MaterialIcons name="device-thermostat" size={32} color="#FFF" />
            <Text style={styles.cardTitle}>Temperature</Text>
          </View>
          <Text style={styles.cardValue}>{temperature !== null ? `${temperature} °C` : '°C'}</Text>
        </View>

        <View style={[styles.card, styles.humidityCard]}>
          <View style={styles.cardHeader}>
            <MaterialIcons name="water" size={32} color="#FFF" />
            <Text style={styles.cardTitle}>Humidity</Text>
          </View>
          <Text style={styles.cardValue}>{humidity !== null ? `${humidity} %` : '%'}</Text>
        </View>
        
        <View style={styles.statusContainer}>
          <Text style={styles.lastUpdatedText}>
            Last updated: {formatTimestamp(lastUpdated)}
          </Text>
          <Text style={styles.connectionText}>
            WebSocket (Bulb): {wsConnected ? 'Connected' : 'Disconnected'}
          </Text>
        </View>
          {renderVoiceControl()}
      </View>
    </View>
  );

  const renderBulbView = () => (
    <View style={styles.bulbContainer}>
      <TouchableOpacity 
        style={[styles.bulbCircle, bulbOn ? styles.bulbOn : styles.bulbOff]}
        onPress={toggleBulb}
      >
        <MaterialIcons 
          name="lightbulb" 
          size={80} 
          color={bulbOn ? "#FFD700" : "#444"} 
        />
      </TouchableOpacity>
      <Text style={styles.bulbStatus}>{bulbOn ? "ON" : "OFF"}</Text>
      <View style={styles.switchRow}>
        <Text style={styles.switchLabel}>Toggle Light</Text>
        <Switch 
          value={bulbOn} 
          onValueChange={toggleBulb}
          trackColor={{ false: "#767577", true: "#81b0ff" }}
          thumbColor={bulbOn ? "#f5dd4b" : "#f4f3f4"}
        />
      </View>
      
      <View style={styles.connectionStatus}>
        <Text style={styles.connectionText}>
          WebSocket: {wsConnected ? 'Connected' : 'Disconnected'}
        </Text>
      </View>
    </View>
  );

  const renderHistoryView = () => (
    <View style={styles.historyContainer}>
      <Text style={styles.chartTitle}>Temperature History</Text>
      <LineChart
        data={{
          labels: historicalLabels,
          datasets: [{ data: historicalTemps }],
        }}
        width={screenWidth - 40}
        height={220}
        chartConfig={{
          backgroundColor: '#fff',
          backgroundGradientFrom: '#f0f0f0',
          backgroundGradientTo: '#fff',
          decimalPlaces: 1,
          color: (opacity = 1) => `rgba(71, 117, 234, ${opacity})`,
          labelColor: (opacity = 1) => `rgba(0, 0, 0, ${opacity})`,
          style: {
            borderRadius: 16
          },
          propsForDots: {
            r: '6',
            strokeWidth: '2',
            stroke: '#4775EA'
          }
        }}
        bezier
        style={styles.chart}
      />
      
      <Text style={[styles.chartTitle, {marginTop: 20}]}>Humidity History</Text>
      <LineChart
        data={{
          labels: historicalLabels,
          datasets: [{ data: historicalHumidity }],
        }}
        width={screenWidth - 40}
        height={220}
        chartConfig={{
          backgroundColor: '#fff',
          backgroundGradientFrom: '#f0f0f0',
          backgroundGradientTo: '#fff',
          decimalPlaces: 1,
          color: (opacity = 1) => `rgba(255, 112, 67, ${opacity})`, // Orange color for humidity
          labelColor: (opacity = 1) => `rgba(0, 0, 0, ${opacity})`,
          style: {
            borderRadius: 16
          },
          propsForDots: {
            r: '6',
            strokeWidth: '2',
            stroke: '#FF7043'
          }
        }}
        bezier
        style={styles.chart}
      />
    </View>
  );

  const renderPasswordView = () => (
    <KeypadComponent 
      onPasswordSet={handlePasswordSet} 
      currentPassword={userPassword}
    />
  );

  const renderRfidView = () => (
    <RFIDComponent 
      rfidLogs={rfidLogs} 
      onClearLogs={clearRfidLogs}
    />
  );

  const renderContent = () => {
    switch(currentView) {
      case 'dashboard':
        return renderDashboard();
      case 'bulb':
        return renderBulbView();
      case 'history':
        return renderHistoryView();
      case 'password':
        return renderPasswordView();
      case 'rfid':
        return renderRfidView();
        case 'facial':
          return <FacialRecognitionScreen />;
      default:
        return renderDashboard();
    }
  };

  const renderSidebar = () => (
    <Animated.View 
      style={[
        styles.sidebar,
        {
          transform: [{ translateX: slideAnim }]
        }
      ]}
    >
      <View style={styles.sidebarHeader}>
        <Text style={styles.sidebarTitle}>Menu</Text>
        <TouchableOpacity onPress={toggleMenu}>
          <MaterialIcons name="close" size={24} color="#FFF" />
        </TouchableOpacity>
      </View>
      
      <TouchableOpacity 
        style={[styles.menuItem, currentView === 'dashboard' && styles.activeMenuItem]} 
        onPress={() => {
          setCurrentView('dashboard');
          setMenuOpen(false);
        }}
      >
        <MaterialIcons name="dashboard" size={24} color={currentView === 'dashboard' ? "#4775EA" : "#555"} />
        <Text style={[styles.menuItemText, currentView === 'dashboard' && styles.activeMenuItemText]}>Dashboard</Text>
      </TouchableOpacity>
      
      <TouchableOpacity 
        style={[styles.menuItem, currentView === 'bulb' && styles.activeMenuItem]} 
        onPress={() => {
          setCurrentView('bulb');
          setMenuOpen(false);
        }}
      >
        <MaterialIcons name="lightbulb" size={24} color={currentView === 'bulb' ? "#4775EA" : "#555"} />
        <Text style={[styles.menuItemText, currentView === 'bulb' && styles.activeMenuItemText]}>Bulb Control</Text>
      </TouchableOpacity>
      
      <TouchableOpacity 
        style={[styles.menuItem, currentView === 'history' && styles.activeMenuItem]} 
        onPress={() => {
          setCurrentView('history');
          setMenuOpen(false);
        }}
      >
        <MaterialIcons name="history" size={24} color={currentView === 'history' ? "#4775EA" : "#555"} />
        <Text style={[styles.menuItemText, currentView === 'history' && styles.activeMenuItemText]}>History</Text>
      </TouchableOpacity>

      <TouchableOpacity 
        style={[styles.menuItem, currentView === 'password' && styles.activeMenuItem]} 
        onPress={() => {
          setCurrentView('password');
          setMenuOpen(false);
        }}
      >
        <MaterialIcons name="security" size={24} color={currentView === 'password' ? "#4775EA" : "#555"} />
        <Text style={[styles.menuItemText, currentView === 'password' && styles.activeMenuItemText]}>Password Setup</Text>
      </TouchableOpacity>

       <TouchableOpacity 
  style={[styles.menuItem, currentView === 'facial' && styles.activeMenuItem]} 
  onPress={() => {
    setCurrentView('facial');
    setMenuOpen(false);
  }}
>
  <MaterialIcons name="face" size={24} color={currentView === 'facial' ? "#4775EA" : "#555"} />
  <Text style={[styles.menuItemText, currentView === 'facial' && styles.activeMenuItemText]}>
    Facial Recognition
  </Text>
</TouchableOpacity>


      <TouchableOpacity 
        style={[styles.menuItem, currentView === 'rfid' && styles.activeMenuItem]} 
        onPress={() => {
          setCurrentView('rfid');
          setMenuOpen(false);
        }}
      >
        <MaterialIcons name="nfc" size={24} color={currentView === 'rfid' ? "#4775EA" : "#555"} />
        <Text style={[styles.menuItemText, currentView === 'rfid' && styles.activeMenuItemText]}>RFID Alerts</Text>
      </TouchableOpacity>
    </Animated.View>
  );

  const getHeaderTitle = () => {
    switch(currentView) {
      case 'dashboard': return 'Smart Home';
      case 'bulb': return 'Bulb Control';
      case 'history': return 'Sensor History';
      case 'password': return 'Password Setup';
      case 'rfid': return 'RFID Alerts';
      case 'facial' : return 'Facial Recognition';
      default: return 'Smart Home';
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.header}>
        <TouchableOpacity onPress={toggleMenu}>
          <MaterialIcons name="menu" size={28} color="#333" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>
          {getHeaderTitle()}
        </Text>
        <TouchableOpacity onPress={fetchDataFromDjango}>
          <MaterialIcons name="refresh" size={28} color="#333" />
        </TouchableOpacity>
      </View>
      
      <ScrollView contentContainerStyle={styles.scrollContainer}>
        {renderContent()}
      </ScrollView>
      
      {renderSidebar()}
      
      {menuOpen && (
        <TouchableOpacity 
          style={styles.overlay} 
          onPress={() => setMenuOpen(false)}
          activeOpacity={0.2}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  voiceControlContainer: {
  backgroundColor: '#fff',
  borderRadius: 15,
  padding: 20,
  marginTop: 20,
  shadowColor: '#000',
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.1,
  shadowRadius: 8,
  elevation: 3,
},
voiceControlTitle: {
  fontSize: 20,
  fontWeight: 'bold',
  marginBottom: 15,
  color: '#333',
},
voiceButton: {
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'center',
  backgroundColor: '#f0f5ff',
  padding: 15,
  borderRadius: 10,
  borderWidth: 2,
  borderColor: '#4775EA',
},
voiceButtonActive: {
  backgroundColor: '#4775EA',
},
voiceButtonText: {
  fontSize: 16,
  fontWeight: 'bold',
  marginLeft: 10,
  color: '#4775EA',
},
voiceButtonActiveText: {
  color: '#fff',
},
voiceCommandContainer: {
  marginTop: 15,
  padding: 15,
  backgroundColor: '#f5f5f5',
  borderRadius: 10,
},
voiceCommandLabel: {
  fontSize: 14,
  color: '#666',
  marginBottom: 5,
},
voiceCommandText: {
  fontSize: 16,
  color: '#333',
},
voiceCommandsHelp: {
  marginTop: 20,
},
voiceCommandsHelpTitle: {
  fontSize: 16,
  fontWeight: 'bold',
  marginBottom: 10,
  color: '#333',
},
voiceCommandsHelpText: {
  fontSize: 14,
  color: '#555',
  marginBottom: 5,
},
  container: {
    flex: 1,
    backgroundColor: '#f7f7f7',
  },
  scrollContainer: {
    padding: 20,
    paddingBottom: 40,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 15,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
  },
  content: {
    width: '100%',
  },
  sensorContainer: {
    marginTop: 20,
  },
  card: {
    padding: 25,
    borderRadius: 16,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
  },
  temperatureCard: {
    backgroundColor: '#FF7043',
  },
  humidityCard: {
    backgroundColor: '#4775EA',
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 15,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#FFF',
    marginLeft: 10,
  },
  cardValue: {
    fontSize: 36,
    fontWeight: 'bold',
    color: '#FFF',
  },
  sidebar: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 250,
    height: '100%',
    backgroundColor: '#fff',
    zIndex: 2,
    paddingTop: 50,
    borderRightWidth: 1,
    borderRightColor: '#e0e0e0',
    shadowColor: '#000',
    shadowOffset: { width: 2, height: 0 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 10,
  },
  sidebarHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
    backgroundColor: '#4775EA',
    paddingTop: 20,
  },
  sidebarTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#FFF',
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 15,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  activeMenuItem: {
    backgroundColor: '#f0f5ff',
    borderLeftWidth: 5,
    borderLeftColor: '#4775EA',
  },
  menuItemText: {
    fontSize: 16,
    marginLeft: 15,
    color: '#555',
  },
  activeMenuItemText: {
    fontWeight: 'bold',
    color: '#4775EA',
  },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.5)',
    zIndex: 1,
  },
  bulbContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 30,
  },
  bulbCircle: {
    width: 180,
    height: 180,
    borderRadius: 90,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 30,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 5,
  },
  bulbOn: {
    backgroundColor: '#FFF9C4',
    borderWidth: 2,
    borderColor: '#FFD700',
  },
  bulbOff: {
    backgroundColor: '#e0e0e0',
    borderWidth: 2,
    borderColor: '#bdbdbd',
  },
  bulbStatus: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 20,
    color: '#333',
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 20,
    borderRadius: 15,
    width: '90%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 5,
    elevation: 2,
  },
  switchLabel: {
    fontSize: 16,
    fontWeight: '500',
    color: '#333',
  },
  historyContainer: {
    padding: 20,
    backgroundColor: '#fff',
    borderRadius: 15,
    marginTop: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 5,
    elevation: 2,
  },
  chartTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 20,
    color: '#333',
    textAlign: 'center',
  },
  chart: {
    borderRadius: 16,
    marginVertical: 10,
    paddingVertical: 10,
  },
  connectionStatus: {
    marginTop: 20,
    padding: 10,
    backgroundColor: '#f0f0f0',
    borderRadius: 8,
  },
  connectionText: {
    fontSize: 14,
    color: '#555',
  },
  statusContainer: {
    backgroundColor: '#fff',
    padding: 15,
    borderRadius: 15,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 5,
    elevation: 2,
  },
  lastUpdatedText: {
    fontSize: 14,
    color: '#555',
    marginBottom: 5,
  },
  // Password Component Styles
  passwordContainer: {
    backgroundColor: '#fff',
    borderRadius: 15,
    padding: 20,
    marginTop: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
  },
  passwordHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
  },
  passwordTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#333',
    marginLeft: 10,
  },
  currentPasswordContainer: {
    backgroundColor: '#e8f5e8',
    padding: 20,
    borderRadius: 12,
    marginBottom: 20,
    alignItems: 'center',
  },
  currentPasswordText: {
    fontSize: 18,
    color: '#2e7d32',
    fontWeight: 'bold',
    marginBottom: 10,
  },
  editButton: {
    backgroundColor: '#4775EA',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
  },
  editButtonText: {
    color: '#fff',
    fontWeight: 'bold',
  },
  passwordInputContainer: {
    marginBottom: 20,
  },
  passwordInputWrapper: {
    marginBottom: 15,
  },
  passwordLabel: {
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 10,
    color: '#333',
  },
  passwordDisplay: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f5f5f5',
    padding: 15,
    borderRadius: 10,
    marginBottom: 10,
  },
  passwordText: {
    fontSize: 18,
    fontFamily: 'monospace',
    flex: 1,
    color: '#333',
  },
  keypadContainer: {
    alignItems: 'center',
  },
  keypadRow: {
    flexDirection: 'row',
    marginBottom: 10,
  },
  keypadButton: {
    backgroundColor: '#4775EA',
    width: 60,
    height: 60,
    borderRadius: 30,
    justifyContent: 'center',
    alignItems: 'center',
    marginHorizontal: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  clearButton: {
    backgroundColor: '#ff7043',
  },
  backButton: {
    backgroundColor: '#757575',
  },
  keypadButtonText: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#fff',
  },
  specialKeyText: {
    fontSize: 16,
  },
  passwordActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 20,
  },
  setPasswordButton: {
    backgroundColor: '#4CAF50',
    padding: 15,
    borderRadius: 10,
    flex: 1,
    marginRight: 10,
    alignItems: 'center',
  },
  setPasswordButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  cancelButton: {
    backgroundColor: '#f44336',
    padding: 15,
    borderRadius: 10,
    flex: 1,
    marginLeft: 10,
    alignItems: 'center',
  },
  cancelButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  // RFID Component Styles
  rfidContainer: {
    backgroundColor: '#fff',
    borderRadius: 15,
    padding: 20,
    marginTop: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
    minHeight: 500,
  },
  rfidHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  rfidTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#333',
    marginLeft: 10,
    flex: 1,
  },
  filterContainer: {
    flexDirection: 'row',
    marginBottom: 20,
  },
  filterButton: {
    backgroundColor: '#f0f0f0',
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 20,
    marginRight: 10,
  },
  activeFilter: {
    backgroundColor: '#4775EA',
  },
  filterText: {
    fontSize: 14,
    color: '#666',
  },
  activeFilterText: {
    color: '#fff',
    fontWeight: 'bold',
  },
  logsList: {
    flex: 1,
  },
  flatList: {
    flex: 1,
  },
  logItem: {
    backgroundColor: '#f9f9f9',
    padding: 15,
    borderRadius: 12,
    marginBottom: 10,
    borderLeftWidth: 4,
  },
  grantedLog: {
    borderLeftColor: '#4CAF50',
    backgroundColor: '#f1f8e9',
  },
  deniedLog: {
    borderLeftColor: '#f44336',
    backgroundColor: '#ffebee',
  },
  logContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  logDetails: {
    marginLeft: 15,
    flex: 1,
  },
  logStatus: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
  },
  logTime: {
    fontSize: 12,
    color: '#666',
    marginTop: 2,
  },
  logRfid: {
    fontSize: 12,
    color: '#999',
    marginTop: 2,
  },
  noLogsContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  noLogsText: {
    fontSize: 16,
    color: '#ccc',
    marginTop: 10,
  },
});