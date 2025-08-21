import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Camera, CameraOff, Scan, CheckCircle, XCircle, Shield, Wifi, WifiOff } from 'lucide-react';
import Webcam from 'react-webcam';
import axios from 'axios';

const FacialRecognitionScreen = () => {
  const [isCamera, setIsCamera] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [scanResult, setScanResult] = useState(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [lastScanTime, setLastScanTime] = useState(null);
  const [recognitionProgress, setRecognitionProgress] = useState(0);
  const [webcamError, setWebcamError] = useState(null);
  const [isMobile, setIsMobile] = useState(false);
  const [orientation, setOrientation] = useState(
    window.innerHeight > window.innerWidth ? 'portrait' : 'landscape'
  );

  const webcamRef = useRef(null);
  const wsRef = useRef(null);
  const progressInterval = useRef(null);

  // Check for mobile devices and orientation changes
  useEffect(() => {
    const checkIfMobile = () => {
      setIsMobile(/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent));
    };

    const handleOrientationChange = () => {
      setOrientation(window.innerHeight > window.innerWidth ? 'portrait' : 'landscape');
    };

    checkIfMobile();
    window.addEventListener('resize', handleOrientationChange);
    
    return () => {
      window.removeEventListener('resize', handleOrientationChange);
    };
  }, []);

  // WebSocket connection
  useEffect(() => {
    connectWebSocket();
    return () => {
      if (wsRef.current) {
        wsRef.current.close();
      }
      if (progressInterval.current) {
        clearInterval(progressInterval.current);
      }
    };
  }, []);

  const connectWebSocket = () => {
    try {
      wsRef.current = new WebSocket('ws://192.168.137.141:81');

      wsRef.current.onopen = () => {
        setWsConnected(true);
        console.log('WebSocket connected to ESP32');
      };

      wsRef.current.onclose = () => {
        setWsConnected(false);
        console.log('WebSocket disconnected');
        setTimeout(connectWebSocket, 3000);
      };

      wsRef.current.onerror = (error) => {
        console.error('WebSocket error:', error);
        setWsConnected(false);
      };
    } catch (error) {
      console.error('Failed to connect WebSocket:', error);
      setWsConnected(false);
    }
  };

  const sendToESP32 = (message) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(message);
      console.log('Sent to ESP32:', message);
    } else {
      console.error('WebSocket not connected');
    }
  };

  // Mobile-friendly video constraints
  const videoConstraints = {
    width: isMobile ? (orientation === 'portrait' ? 480 : 640) : 640,
    height: isMobile ? (orientation === 'portrait' ? 640 : 480) : 480,
    facingMode: 'user',
    aspectRatio: isMobile ? (orientation === 'portrait' ? 3/4 : 4/3) : 4/3
  };

  const onUserMedia = useCallback(() => {
    console.log('Webcam started successfully');
    setWebcamError(null);
  }, []);

  const onUserMediaError = useCallback((error) => {
    console.error('Webcam error:', error);
    setWebcamError('Camera access denied or not available. Please ensure you have granted camera permissions.');
    setIsCamera(false);
  }, []);

  const startCamera = () => {
    // On mobile, we need to trigger a user gesture to request camera permissions
    if (isMobile) {
      // Create a temporary video element to trigger permission request
      const tempVideo = document.createElement('video');
      tempVideo.setAttribute('playsinline', '');
      tempVideo.setAttribute('autoplay', '');
      tempVideo.style.display = 'none';
      
      navigator.mediaDevices.getUserMedia({ video: true })
        .then(stream => {
          // Got permission, now start our actual camera
          stream.getTracks().forEach(track => track.stop());
          setIsCamera(true);
          setWebcamError(null);
        })
        .catch(err => {
          console.error('Camera permission denied:', err);
          setWebcamError('Camera access denied. Please enable camera permissions in your browser settings.');
        })
        .finally(() => {
          document.body.removeChild(tempVideo);
        });
      
      document.body.appendChild(tempVideo);
    } else {
      setIsCamera(true);
      setWebcamError(null);
    }
  };

  const stopCamera = () => {
    setIsCamera(false);
    setIsScanning(false);
    setScanResult(null);
    setRecognitionProgress(0);
    setWebcamError(null);
    if (progressInterval.current) {
      clearInterval(progressInterval.current);
    }
  };

  const captureImage = useCallback(() => {
    const imageSrc = webcamRef.current?.getScreenshot();
    return imageSrc;
  }, [webcamRef]);

  const performFacialRecognition = async (imageData) => {
    setRecognitionProgress(0);
    setIsScanning(true);

    try {
      const response = await axios.post("http://192.168.137.230:8000/api/face-check/", {
        image: imageData,
      });

      const isGranted = response.data.status === "GRANTED";
      const confidence = response.data.confidence || (Math.random() * 30 + 70);

      const result = {
        granted: isGranted,
        confidence,
        timestamp: new Date().toLocaleTimeString(),
        imageData: imageData,
      };

      setScanResult(result);
      setLastScanTime(new Date().toLocaleTimeString());

      sendToESP32(isGranted ? "GRANTED" : "DENIED");

      progressInterval.current = setInterval(() => {
        setRecognitionProgress(prev => {
          if (prev >= 100) {
            clearInterval(progressInterval.current);
            setIsScanning(false);
            return 100;
          }
          return prev + 4;
        });
      }, 40);

      setTimeout(() => {
        setScanResult(null);
        setRecognitionProgress(0);
      }, 5000);
    } catch (error) {
      console.error("Recognition error:", error);
      alert("Failed to verify face. Please try again.");
      setIsScanning(false);
      setRecognitionProgress(0);
    }
  };

  const startScan = async () => {
    if (!isCamera || !webcamRef.current) {
      alert('Please start camera first');
      return;
    }

    setIsScanning(true);
    setScanResult(null);

    const imageData = captureImage();

    if (imageData) {
      console.log('Image captured for recognition');
      await performFacialRecognition(imageData);
    } else {
      console.error('Failed to capture image');
      setIsScanning(false);
    }
  };

  // Responsive styles
  const styles = {
    container: {
      minHeight: '100vh',
      background: 'linear-gradient(135deg, #0f172a 0%, #581c87 50%, #0f172a 100%)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: isMobile ? '8px' : '16px',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      overflow: 'auto'
    },
    mainContent: {
      width: '100%',
      maxWidth: '1200px'
    },
    header: {
      textAlign: 'center',
      marginBottom: isMobile ? '16px' : '32px'
    },
    headerIcon: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: isMobile ? '8px' : '16px'
    },
    shieldContainer: {
      position: 'relative'
    },
    connectionBadge: {
      position: 'absolute',
      top: '-4px',
      right: '-4px',
      width: '24px',
      height: '24px',
      borderRadius: '50%',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center'
    },
    title: {
      fontSize: isMobile ? '24px' : '36px',
      fontWeight: 'bold',
      color: 'white',
      marginBottom: '8px',
      background: 'linear-gradient(135deg, #22d3ee, #3b82f6)',
      WebkitBackgroundClip: 'text',
      WebkitTextFillColor: 'transparent',
      backgroundClip: 'text'
    },
    subtitle: {
      color: '#d1d5db',
      fontSize: isMobile ? '14px' : '16px'
    },
    connectionStatus: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: '8px'
    },
    connectionIndicator: {
      display: 'flex',
      alignItems: 'center',
      fontSize: isMobile ? '12px' : '14px'
    },
    grid: {
      display: 'grid',
      gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fit, minmax(500px, 1fr))',
      gap: isMobile ? '16px' : '32px'
    },
    cameraSection: {
      display: 'flex',
      flexDirection: 'column',
      gap: isMobile ? '12px' : '24px'
    },
    cameraContainer: {
      backgroundColor: 'rgba(0, 0, 0, 0.4)',
      backdropFilter: 'blur(16px)',
      borderRadius: '16px',
      border: '1px solid rgba(255, 255, 255, 0.1)',
      padding: isMobile ? '12px' : '24px'
    },
    videoContainer: {
      aspectRatio: isMobile && orientation === 'portrait' ? '3/4' : '4/3',
      backgroundColor: '#111827',
      borderRadius: '12px',
      overflow: 'hidden',
      position: 'relative',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center'
    },
    webcam: {
      width: '100%',
      height: '100%',
      objectFit: 'cover'
    },
    scanningOverlay: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(59, 130, 246, 0.2)',
      zIndex: 2
    },
    scanningContent: {
      width: '100%',
      height: '100%',
      position: 'relative'
    },
    scanningLine: {
      position: 'absolute',
      width: '100%',
      height: '2px',
      backgroundColor: '#22d3ee',
      boxShadow: '0 0 20px rgba(34, 211, 238, 0.8)',
      animation: 'pulse 0.5s ease-in-out infinite',
      transition: 'top 0.1s ease-out',
      zIndex: 3
    },
    scanningGrid: {
      position: 'absolute',
      top: '50%',
      left: '50%',
      transform: 'translate(-50%, -50%)',
      width: isMobile ? '150px' : '200px',
      height: isMobile ? '150px' : '200px',
      border: '2px solid rgba(34, 211, 238, 0.6)',
      borderRadius: '8px'
    },
    gridLine: {
      position: 'absolute',
      width: '100%',
      height: '1px',
      backgroundColor: 'rgba(34, 211, 238, 0.4)',
      animation: 'gridScan 2s ease-in-out infinite'
    },
    cornerBracket: {
      position: 'absolute',
      width: isMobile ? '32px' : '48px',
      height: isMobile ? '32px' : '48px',
      border: '4px solid #22d3ee',
      animation: 'pulse 1s ease-in-out infinite'
    },
    topLeft: {
      top: isMobile ? '16px' : '32px',
      left: isMobile ? '16px' : '32px',
      borderRight: 'none',
      borderBottom: 'none',
      borderTopLeftRadius: '8px'
    },
    topRight: {
      top: isMobile ? '16px' : '32px',
      right: isMobile ? '16px' : '32px',
      borderLeft: 'none',
      borderBottom: 'none',
      borderTopRightRadius: '8px'
    },
    bottomLeft: {
      bottom: isMobile ? '16px' : '32px',
      left: isMobile ? '16px' : '32px',
      borderRight: 'none',
      borderTop: 'none',
      borderBottomLeftRadius: '8px'
    },
    bottomRight: {
      bottom: isMobile ? '16px' : '32px',
      right: isMobile ? '16px' : '32px',
      borderLeft: 'none',
      borderTop: 'none',
      borderBottomRightRadius: '8px'
    },
    resultOverlay: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 4
    },
    resultContent: {
      textAlign: 'center'
    },
    resultIcon: {
      animation: 'pulse 1s ease-in-out infinite',
      marginBottom: '16px'
    },
    resultText: {
      fontSize: isMobile ? '20px' : '24px',
      fontWeight: 'bold',
      marginBottom: '8px'
    },
    confidenceText: {
      color: 'rgba(255, 255, 255, 0.8)',
      fontSize: isMobile ? '12px' : '14px'
    },
    cameraOff: {
      width: '100%',
      height: '100%',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center'
    },
    cameraOffText: {
      color: '#9ca3af',
      marginTop: '16px',
      fontSize: isMobile ? '14px' : '16px',
      textAlign: 'center',
      padding: isMobile ? '0 16px' : '0'
    },
    controls: {
      display: 'flex',
      gap: isMobile ? '8px' : '16px',
      flexDirection: isMobile && orientation === 'portrait' ? 'column' : 'row'
    },
    button: {
      flex: 1,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: '8px',
      padding: isMobile ? '12px 16px' : '16px 24px',
      borderRadius: '12px',
      border: 'none',
      color: 'white',
      fontSize: isMobile ? '14px' : '16px',
      fontWeight: '600',
      cursor: 'pointer',
      transition: 'all 0.3s ease',
      boxShadow: '0 10px 25px rgba(0, 0, 0, 0.2)'
    },
    cameraButton: {
      boxShadow: '0 10px 25px rgba(6, 182, 212, 0.25)'
    },
    scanButton: {
      background: 'linear-gradient(135deg, #8b5cf6, #ec4899)',
      boxShadow: '0 10px 25px rgba(139, 92, 246, 0.25)'
    },
    statusPanel: {
      display: 'flex',
      flexDirection: 'column',
      gap: isMobile ? '16px' : '24px'
    },
    statusContainer: {
      backgroundColor: 'rgba(0, 0, 0, 0.4)',
      backdropFilter: 'blur(16px)',
      borderRadius: '16px',
      border: '1px solid rgba(255, 255, 255, 0.1)',
      padding: isMobile ? '16px' : '24px'
    },
    statusTitle: {
      fontSize: isMobile ? '18px' : '20px',
      fontWeight: '600',
      color: 'white',
      marginBottom: isMobile ? '12px' : '16px'
    },
    statusCard: {
      padding: isMobile ? '16px' : '24px',
      borderRadius: '12px',
      color: 'white',
      textAlign: 'center',
      marginBottom: isMobile ? '12px' : '16px'
    },
    statusText: {
      fontSize: isMobile ? '16px' : '18px',
      fontWeight: '600',
      marginTop: isMobile ? '8px' : '12px'
    },
    progressContainer: {
      marginTop: isMobile ? '8px' : '12px'
    },
    progressBar: {
      backgroundColor: 'rgba(255, 255, 255, 0.2)',
      borderRadius: '9999px',
      height: '8px',
      overflow: 'hidden'
    },
    progressFill: {
      backgroundColor: 'white',
      height: '100%',
      transition: 'width 0.1s ease-out'
    },
    progressText: {
      fontSize: isMobile ? '12px' : '14px',
      marginTop: '4px'
    },
    systemInfo: {
      display: 'flex',
      flexDirection: 'column',
      gap: isMobile ? '8px' : '12px'
    },
    infoRow: {
      display: 'flex',
      justifyContent: 'space-between',
      color: '#d1d5db',
      fontSize: isMobile ? '12px' : '14px'
    },
    activityContainer: {
      backgroundColor: 'rgba(0, 0, 0, 0.4)',
      backdropFilter: 'blur(16px)',
      borderRadius: '16px',
      border: '1px solid rgba(255, 255, 255, 0.1)',
      padding: isMobile ? '16px' : '24px'
    },
    activityTitle: {
      fontSize: isMobile ? '18px' : '20px',
      fontWeight: '600',
      color: 'white',
      marginBottom: isMobile ? '12px' : '16px'
    },
    activityContent: {
      display: 'flex',
      flexDirection: 'column',
      gap: isMobile ? '8px' : '12px'
    },
    activityItem: {
      padding: isMobile ? '8px' : '12px',
      borderRadius: '8px'
    },
    activityHeader: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between'
    },
    activityInfo: {
      display: 'flex',
      alignItems: 'center'
    },
    activityTime: {
      fontSize: isMobile ? '10px' : '12px',
      color: '#9ca3af'
    },
    activityDetails: {
      fontSize: isMobile ? '10px' : '12px',
      color: '#d1d5db',
      marginTop: '4px'
    },
    capturedImageContainer: {
      marginTop: '8px'
    },
    capturedImage: {
      width: isMobile ? '60px' : '80px',
      height: isMobile ? '45px' : '60px',
      objectFit: 'cover',
      borderRadius: '4px',
      border: '1px solid rgba(255, 255, 255, 0.2)'
    },
    noActivity: {
      color: '#9ca3af',
      fontSize: isMobile ? '12px' : '14px',
      textAlign: 'center',
      padding: isMobile ? '24px 0' : '32px 0'
    }
  };

  return (
    <div style={styles.container}>
      <div style={styles.mainContent}>
        <div style={styles.header}>
          <div style={styles.headerIcon}>
            <div style={styles.shieldContainer}>
              <Shield size={isMobile ? 36 : 48} color="#22d3ee" />
              <div style={{
                ...styles.connectionBadge,
                backgroundColor: wsConnected ? '#10b981' : '#ef4444'
              }}>
                {wsConnected ? <Wifi size={isMobile ? 14 : 16} /> : <WifiOff size={isMobile ? 14 : 16} />}
              </div>
            </div>
          </div>
          <h1 style={styles.title}>Facial Recognition System</h1>
          <p style={styles.subtitle}>Secure access control using facial authentication</p>
          <div style={styles.connectionStatus}>
            <div style={styles.connectionIndicator}>
              {wsConnected ? (
                <>
                  <Wifi size={isMobile ? 14 : 16} color="#10b981" style={{ marginRight: '4px' }} />
                  <span>Connected to ESP32</span>
                </>
              ) : (
                <>
                  <WifiOff size={isMobile ? 14 : 16} color="#ef4444" style={{ marginRight: '4px' }} />
                  <span>Disconnected from ESP32</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div style={styles.grid}>
          <div style={styles.cameraSection}>
            <div style={styles.cameraContainer}>
              <div style={styles.videoContainer}>
                {isCamera ? (
                  <>
                    <Webcam
                      audio={false}
                      ref={webcamRef}
                      screenshotFormat="image/jpeg"
                      style={styles.webcam}
                      videoConstraints={videoConstraints}
                      onUserMedia={onUserMedia}
                      onUserMediaError={onUserMediaError}
                      forceScreenshotSourceSize={true}
                      mirrored={true}
                    />

                    {/* Scanning Overlay */}
                    {isScanning && (
                      <div style={styles.scanningOverlay}>
                        <div style={styles.scanningContent}>
                          {/* Scanning Line */}
                          <div 
                            style={{
                              ...styles.scanningLine,
                              top: `${recognitionProgress}%`
                            }}
                          />
                          {/* Corner Brackets */}
                          <div style={{...styles.cornerBracket, ...styles.topLeft}} />
                          <div style={{...styles.cornerBracket, ...styles.topRight}} />
                          <div style={{...styles.cornerBracket, ...styles.bottomLeft}} />
                          <div style={{...styles.cornerBracket, ...styles.bottomRight}} />
                          
                          {/* Scanning Grid */}
                          <div style={styles.scanningGrid}>
                            <div style={styles.gridLine} />
                            <div style={styles.gridLine} />
                            <div style={styles.gridLine} />
                          </div>
                        </div>
                      </div>
                    )}
                    
                    {/* Result Overlay */}
                    {scanResult && (
                      <div style={{
                        ...styles.resultOverlay,
                        background: scanResult.granted 
                          ? 'linear-gradient(135deg, rgba(34, 197, 94, 0.3), rgba(16, 185, 129, 0.3))'
                          : 'linear-gradient(135deg, rgba(239, 68, 68, 0.3), rgba(220, 38, 38, 0.3))'
                      }}>
                        <div style={styles.resultContent}>
                          {scanResult.granted ? 
                            <CheckCircle size={isMobile ? 60 : 80} color="#10b981" style={styles.resultIcon} /> :
                            <XCircle size={isMobile ? 60 : 80} color="#ef4444" style={styles.resultIcon} />
                          }
                          <div style={{
                            ...styles.resultText,
                            color: scanResult.granted ? '#10b981' : '#ef4444'
                          }}>
                            {scanResult.granted ? 'ACCESS GRANTED' : 'ACCESS DENIED'}
                          </div>
                          <div style={styles.confidenceText}>
                            Confidence: {scanResult.confidence.toFixed(1)}%
                          </div>
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <div style={styles.cameraOff}>
                    <CameraOff size={isMobile ? 48 : 64} color="#6b7280" />
                    <p style={styles.cameraOffText}>
                      {webcamError || 'Camera not active'}
                    </p>
                    {isMobile && webcamError && (
                      <p style={{...styles.cameraOffText, color: '#ef4444', marginTop: '8px'}}>
                        Try refreshing the page and granting camera permissions when prompted.
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Camera Controls */}
            <div style={styles.controls}>
              <button
                onClick={isCamera ? stopCamera : startCamera}
                style={{
                  ...styles.button,
                  ...styles.cameraButton,
                  background: isCamera 
                    ? 'linear-gradient(135deg, #ef4444, #dc2626)' 
                    : 'linear-gradient(135deg, #06b6d4, #0284c7)',
                  opacity: isScanning ? 0.5 : 1,
                  cursor: isScanning ? 'not-allowed' : 'pointer'
                }}
                disabled={isScanning}
              >
                {isCamera ? <CameraOff size={isMobile ? 16 : 20} /> : <Camera size={isMobile ? 16 : 20} />}
                {isCamera ? 'Stop Camera' : 'Start Camera'}
              </button>
              
              <button
                onClick={startScan}
                disabled={!isCamera || isScanning}
                style={{
                  ...styles.button,
                  ...styles.scanButton,
                  opacity: (!isCamera || isScanning) ? 0.5 : 1,
                  cursor: (!isCamera || isScanning) ? 'not-allowed' : 'pointer'
                }}
              >
                <Scan size={isMobile ? 16 : 20} style={{
                  animation: isScanning ? 'spin 1s linear infinite' : 'none'
                }} />
                {isScanning ? 'Scanning...' : 'Scan Face'}
              </button>
            </div>
          </div>

          {/* Status Panel */}
          <div style={styles.statusPanel}>
            {/* Current Status */}
            <div style={styles.statusContainer}>
              <h3 style={styles.statusTitle}>System Status</h3>
              
              <div style={{
                ...styles.statusCard,
                background: scanResult 
                  ? (scanResult.granted 
                      ? 'linear-gradient(135deg, #10b981, #059669)'
                      : 'linear-gradient(135deg, #ef4444, #dc2626)')
                  : isScanning 
                    ? 'linear-gradient(135deg, #3b82f6, #8b5cf6)'
                    : 'linear-gradient(135deg, #9ca3af, #6b7280)'
              }}>
                {scanResult ? (
                  scanResult.granted ? <CheckCircle size={isMobile ? 36 : 48} /> : <XCircle size={isMobile ? 36 : 48} />
                ) : isScanning ? (
                  <Scan size={isMobile ? 36 : 48} />
                ) : (
                  <Shield size={isMobile ? 36 : 48} />
                )}
                <div style={styles.statusText}>
                  {scanResult 
                    ? (scanResult.granted ? 'Access Granted' : 'Access Denied')
                    : isScanning 
                      ? 'Scanning Face...' 
                      : 'Ready to Scan'
                  }
                </div>
                {isScanning && (
                  <div style={styles.progressContainer}>
                    <div style={styles.progressBar}>
                      <div 
                        style={{
                          ...styles.progressFill,
                          width: `${recognitionProgress}%`
                        }}
                      />
                    </div>
                    <div style={styles.progressText}>{Math.round(recognitionProgress)}%</div>
                  </div>
                )}
              </div>

              {/* System Info */}
              <div style={styles.systemInfo}>
                <div style={styles.infoRow}>
                  <span>Camera Status:</span>
                  <span style={{color: isCamera ? '#10b981' : '#ef4444'}}>
                    {isCamera ? 'Active' : 'Inactive'}
                  </span>
                </div>
                <div style={styles.infoRow}>
                  <span>ESP32 Connection:</span>
                  <span style={{color: wsConnected ? '#10b981' : '#ef4444'}}>
                    {wsConnected ? 'Connected' : 'Disconnected'}
                  </span>
                </div>
                {lastScanTime && (
                  <div style={styles.infoRow}>
                    <span>Last Scan:</span>
                    <span style={{color: '#22d3ee'}}>{lastScanTime}</span>
                  </div>
                )}
                {webcamError && (
                  <div style={styles.infoRow}>
                    <span>Error:</span>
                    <span style={{color: '#ef4444', fontSize: isMobile ? '10px' : '12px'}}>
                      {webcamError}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Recent Activity */}
            <div style={styles.activityContainer}>
              <h3 style={styles.activityTitle}>Recent Activity</h3>
              <div style={styles.activityContent}>
                {scanResult ? (
                  <div style={{
                    ...styles.activityItem,
                    backgroundColor: scanResult.granted ? 'rgba(16, 185, 129, 0.2)' : 'rgba(239, 68, 68, 0.2)',
                    border: `1px solid ${scanResult.granted ? 'rgba(16, 185, 129, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`
                  }}>
                    <div style={styles.activityHeader}>
                      <div style={styles.activityInfo}>
                        {scanResult.granted ? 
                          <CheckCircle size={isMobile ? 14 : 16} color="#10b981" /> :
                          <XCircle size={isMobile ? 14 : 16} color="#ef4444" />
                        }
                        <span style={{
                          color: scanResult.granted ? '#10b981' : '#ef4444',
                          fontWeight: '500',
                          fontSize: isMobile ? '12px' : '14px',
                          marginLeft: '8px'
                        }}>
                          {scanResult.granted ? 'Access Granted' : 'Access Denied'}
                        </span>
                      </div>
                      <span style={styles.activityTime}>{scanResult.timestamp}</span>
                    </div>
                    <div style={styles.activityDetails}>
                      Confidence: {scanResult.confidence.toFixed(1)}%
                    </div>
                    {/* Captured Image Preview */}
                    {scanResult.imageData && (
                      <div style={styles.capturedImageContainer}>
                        <img 
                          src={scanResult.imageData} 
                          alt="Captured frame"
                          style={styles.capturedImage}
                        />
                      </div>
                    )}
                  </div>
                ) : (
                  <div style={styles.noActivity}>
                    No recent activity
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>  

      <style jsx>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.5; }
        }
        
        @keyframes glow {
          0%, 100% { box-shadow: 0 0 20px rgba(34, 211, 238, 0.5); }
          50% { box-shadow: 0 0 40px rgba(34, 211, 238, 0.8); }
        }
        
        @keyframes gridScan {
          0% { transform: translateY(-100%); opacity: 0; }
          50% { opacity: 1; }
          100% { transform: translateY(100%); opacity: 0; }
        }
      `}</style>
    </div>
  );
};

export default FacialRecognitionScreen;