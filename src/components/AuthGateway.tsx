/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import {
  User as UserIcon,
  Lock,
  ArrowLeft,
  ArrowRight,
  Mail,
  Phone,
  UserPlus,
  CheckCircle2,
  RefreshCw,
  KeyRound,
  AlertCircle,
  Eye,
  EyeOff,
  MessageCircle,
  BookOpen,
  ExternalLink,
  Camera,
  MapPin,
  Sparkles,
} from 'lucide-react';
import { User, UserRole, SwanayaDatabase, Student, Instructor, Course } from '../db/mockDb';
import { SYNTHETIC_DEMO_TENANT } from '../db/tenantSeed';
import { setAuthToken, setSuperAdminToken } from '../utils/authSession';
import { auth } from '../firebase';
import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { academyService } from '../services/academyService';
import campusStudioImg from '../assets/images/academy_campus_studio_1794672061245.jpg';
import filmProductionImg from '../assets/images/academy_film_production_1794672061497.jpg';
import codingLabImg from '../assets/images/academy_coding_lab_1794672063747.jpg';

const ACADEMY_GALLERY = [
  {
    id: 'campus',
    src: campusStudioImg,
    alt: 'Swanaya Media Academy main campus atrium with collaborative glass studios in Kerala',
    title: 'Swanaya Campus Atrium',
    subtitle: 'Architectural studios & collaborative learning spaces',
    location: 'Thiruvananthapuram, Kerala',
  },
  {
    id: 'cinema',
    src: filmProductionImg,
    alt: 'Students training with cinema camera equipment and studio lighting inside Swanaya Media Academy',
    title: 'Cinema & Media Stage',
    subtitle: 'Hands-on camera direction, lighting & post-production',
    location: 'Studio Floor A',
  },
  {
    id: 'coding',
    src: codingLabImg,
    alt: 'Mentor guiding software engineering students at workstations in the AI engineering lab',
    title: 'AI & Software Lab',
    subtitle: 'Production web engineering & mentored studio builds',
    location: 'Engineering Wing',
  },
];

const DEMO_ROLE_BUTTONS: { role: string; label: string }[] = [
  { role: 'PRINCIPAL', label: 'Principal' },
  { role: 'HOD', label: 'HOD' },
  { role: 'ADMIN', label: 'Inst Admin' },
  { role: 'INSTRUCTOR', label: 'Faculty' },
  { role: 'TRAINER', label: 'Trainer' },
  { role: 'STUDENT', label: 'Student' },
  { role: 'PARENT', label: 'Parent' },
  { role: 'FINANCE', label: 'Finance' },
];

interface AuthGatewayProps {
  onLoginSuccess: (user: User) => void;
  onBack: () => void;
  initialCourseId?: string;
  initialAuthMode?: 'signin' | 'register';
  onOpenCourseSelection?: (currentCourseId?: string) => void;
}

export default function AuthGateway({
  onLoginSuccess,
  onBack,
  initialCourseId,
  initialAuthMode,
  onOpenCourseSelection,
}: AuthGatewayProps) {
  const [authMode, setAuthMode] = useState<'signin' | 'register' | 'verify'>(initialAuthMode || 'signin');

  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [showRegConfirmPassword, setShowRegConfirmPassword] = useState(false);

  // Sign In state
  const [loginInput, setLoginInput] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Dynamic Database state (merge local DB + Firestore courses)
  const [coursesList, setCoursesList] = useState<Course[]>(() => SwanayaDatabase.get<Course[]>('courses') || []);
  const academySettings = SwanayaDatabase.get<any>('settings') || {};
  const adminWhatsAppPhone = academySettings.adminWhatsAppPhone || '+91 8289900297';
  const cleanAdminPhone = adminWhatsAppPhone.replace(/[^\d+]/g, '').replace(/^\+/, '');

  // Registration state
  const [regName, setRegName] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regCourseId, setRegCourseId] = useState(initialCourseId || coursesList[0]?.id || '');
  const [regWhatsappPhone, setRegWhatsappPhone] = useState('');
  const [regWhatsappOptIn, setRegWhatsappOptIn] = useState(true);
  const [regRole, setRegRole] = useState<UserRole>('STUDENT');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');

  // Email OTP Verification state
  const [generatedOtp, setGeneratedOtp] = useState('');
  const [enteredOtp, setEnteredOtp] = useState('');
  const [verificationError, setVerificationError] = useState('');
  const [resendNotification, setResendNotification] = useState(false);

  // Academy Showcase Gallery state
  const [featuredPhotoId, setFeaturedPhotoId] = useState<string>('campus');
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const featuredPhoto = ACADEMY_GALLERY.find((item) => item.id === featuredPhotoId) || ACADEMY_GALLERY[0];
  const secondaryPhotos = ACADEMY_GALLERY.filter((item) => item.id !== featuredPhoto.id);

  useEffect(() => {
    if (initialAuthMode) {
      setAuthMode(initialAuthMode);
    }
  }, [initialAuthMode]);

  useEffect(() => {
    if (initialCourseId) {
      setRegCourseId(initialCourseId);
    }
  }, [initialCourseId]);

  useEffect(() => {
    let mounted = true;
    const syncCourses = async () => {
      const local = SwanayaDatabase.get<Course[]>('courses') || [];
      let cloud: any[] = [];
      try {
        const fetched = await academyService.getCourses();
        if (Array.isArray(fetched)) cloud = fetched;
      } catch {
        // Offline/local store fallback
      }
      if (!mounted) return;
      const mergedMap = new Map<string, Course>();
      local.forEach((c) => c?.id && mergedMap.set(c.id, c));
      cloud.forEach((raw: any) => {
        if (raw?.id && !mergedMap.has(raw.id)) {
          mergedMap.set(raw.id, {
            id: raw.id,
            code: raw.code || raw.id.slice(0, 8).toUpperCase(),
            name: raw.name || raw.title || 'Academy Course',
            description: raw.description || '',
            duration: raw.duration || '6 Months',
            level: raw.level || 'DIPLOMA',
            eligibility: raw.eligibility || '',
            fee: Number(raw.fee ?? raw.fees ?? 0),
            mode: raw.mode || 'HYBRID',
            status: raw.status || 'ACTIVE',
            thumbnailUrl: raw.thumbnailUrl || '',
            coordinator: raw.coordinator || 'Academic Director',
            learningObjectives: Array.isArray(raw.learningObjectives) ? raw.learningObjectives : [],
            careerOutcomes: Array.isArray(raw.careerOutcomes) ? raw.careerOutcomes : [],
          });
        }
      });
      const active = Array.from(mergedMap.values()).filter((c) => c.status !== 'ARCHIVED');
      setCoursesList(active);
      if (active.length > 0) {
        setRegCourseId((prev) => prev || initialCourseId || active[0].id);
      }
    };
    syncCourses();
    return () => {
      mounted = false;
    };
  }, [initialCourseId]);

  const handleGoogleLogin = async () => {
    setError('');
    setLoading(true);
    const provider = new GoogleAuthProvider();
    try {
      const result = await signInWithPopup(auth, provider);
      const firebaseUser = result.user;

      let userProfile = await academyService.getUserProfile(firebaseUser.uid);
      if (!userProfile) {
        userProfile = {
          id: firebaseUser.uid,
          name: firebaseUser.displayName || 'New Scholar',
          email: firebaseUser.email,
          role: 'STUDENT',
          status: 'ACTIVE',
        };
        await academyService.createUserProfile(firebaseUser.uid, userProfile);
      }

      onLoginSuccess(userProfile as User);
    } catch (err: any) {
      setError('Google Login failed: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  // Launch isolated synthetic demo persona via backend token endpoint
  const handleDemoSandboxLogin = async (role: string) => {
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/demo-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Could not start synthetic demo session.');
      }

      setAuthToken(data.token || null);
      SwanayaDatabase.setActiveTenant(SYNTHETIC_DEMO_TENANT);

      const sandboxUsers = SwanayaDatabase.get<User[]>('users') || [];
      const matched = sandboxUsers.find((u) => u.role === role);
      const signedInUser: User = matched || {
        id: data.user.id,
        username: data.user.username,
        email: data.user.email,
        name: data.user.name,
        role: data.user.role,
        tenantId: SYNTHETIC_DEMO_TENANT.id,
        avatarUrl: `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(data.user.name)}`,
        status: 'ACTIVE',
        isVerified: true,
        isDemo: true,
        createdAt: new Date().toISOString().split('T')[0],
      };

      onLoginSuccess(signedInUser);
    } catch (err: any) {
      setError(err?.message || 'Unable to launch synthetic demo.');
    } finally {
      setLoading(false);
    }
  };

  // Handle Username & Password Login (calls real server auth first)
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    const cleanInput = loginInput.trim().toLowerCase();
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          usernameOrEmail: cleanInput,
          password,
        }),
      });
      const data = await res.json();

      if (res.ok && data.ok && data.user) {
        setAuthToken(data.token || null);
        if (data.user.role === 'SUPER_ADMIN') {
          setSuperAdminToken(data.token || null);
        }
        if (data.user.isDemo || data.user.tenantId === SYNTHETIC_DEMO_TENANT.id) {
          SwanayaDatabase.setActiveTenant(SYNTHETIC_DEMO_TENANT);
        }

        const localUsers = SwanayaDatabase.get<User[]>('users') || [];
        const localMatch = localUsers.find(
          (u) =>
            u.id === data.user.id ||
            (u.username && u.username.toLowerCase() === cleanInput) ||
            u.email.toLowerCase() === String(data.user.email || '').toLowerCase()
        );

        const signedIn: User = localMatch
          ? { ...localMatch, isDemo: Boolean(data.user.isDemo), tenantId: data.user.tenantId }
          : {
              id: data.user.id,
              username: data.user.username,
              email: data.user.email,
              name: data.user.name,
              role: data.user.role,
              tenantId: data.user.tenantId,
              avatarUrl: `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(data.user.name)}`,
              status: 'ACTIVE',
              isVerified: true,
              isDemo: Boolean(data.user.isDemo),
              createdAt: new Date().toISOString().split('T')[0],
            };

        onLoginSuccess(signedIn);
        return;
      }

      setError(data?.error || 'Invalid credentials. Please check your username/email and password.');
      setLoading(false);
    } catch {
      setError('Unable to reach authentication service.');
      setLoading(false);
    }
  };

  // Registration Step 1: Validate inputs, then move to OTP verification
  const handleRegisterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!regName.trim() || !regUsername.trim() || !regEmail.trim() || !regPassword) {
      setError('Please fill in all required fields including your preferred Username.');
      return;
    }

    if (regPassword !== regConfirmPassword) {
      setError('Passwords do not match. Please try again.');
      return;
    }

    if (regPassword.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    const cleanEmail = regEmail.trim().toLowerCase();
    const cleanUsername = regUsername.trim().toLowerCase();

    const usersList = SwanayaDatabase.get<User[]>('users') || [];
    const existing = usersList.find(
      (u) =>
        (u.username && u.username.toLowerCase() === cleanUsername) ||
        u.email.toLowerCase() === cleanEmail
    );

    if (existing) {
      setError('An account with this username or email address already exists.');
      return;
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    setGeneratedOtp(otp);
    setEnteredOtp('');
    setVerificationError('');
    setResendNotification(false);
    setAuthMode('verify');
  };

  const handleResendOtp = () => {
    const newOtp = Math.floor(100000 + Math.random() * 900000).toString();
    setGeneratedOtp(newOtp);
    setEnteredOtp('');
    setVerificationError('');
    setResendNotification(true);
    setTimeout(() => setResendNotification(false), 4000);
  };

  // Registration Step 2: Persist real salted/hashed account on server + save tenant profile
  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerificationError('');

    if (enteredOtp.trim() !== generatedOtp.trim()) {
      setVerificationError('Invalid verification code. Please check the 6-digit OTP shown above.');
      return;
    }

    setLoading(true);
    try {
      const activeTenant = SwanayaDatabase.getActiveTenant();
      const finalWhatsapp = regWhatsappPhone.trim() || regPhone.trim() || '+91 94460 00000';

      const registerRes = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: regName.trim(),
          username: regUsername.trim().toLowerCase(),
          email: regEmail.trim().toLowerCase(),
          password: regPassword,
          role: regRole,
          tenantId: activeTenant?.id || 'tenant-swanaya-media',
          phone: regPhone.trim(),
          whatsappPhone: finalWhatsapp,
          preferredCourseId: regCourseId,
        }),
      });

      const registerData = await registerRes.json();
      if (!registerRes.ok || !registerData.ok) {
        setVerificationError(registerData.error || 'Account registration failed on server.');
        setLoading(false);
        return;
      }

      setAuthToken(registerData.token || null);

      const newUserId = registerData.user?.id || `usr-${Date.now()}`;
      const newUser: User = {
        id: newUserId,
        username: regUsername.trim().toLowerCase(),
        email: regEmail.trim().toLowerCase(),
        name: regName.trim(),
        role: regRole,
        tenantId: activeTenant?.id || 'tenant-swanaya-media',
        avatarUrl: `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(regName.trim())}`,
        status: 'ACTIVE',
        createdAt: new Date().toISOString().split('T')[0],
        isVerified: true,
        whatsappPhone: finalWhatsapp,
        whatsappOptIn: regWhatsappOptIn,
        preferredCourseId: regCourseId,
      };

      const usersList = SwanayaDatabase.get<User[]>('users') || [];
      SwanayaDatabase.set('users', [...usersList, newUser]);

      if (regRole === 'STUDENT') {
        const studentsList = SwanayaDatabase.get<Student[]>('students') || [];
        const newStudent: Student = {
          id: `s-${Date.now()}`,
          studentId: `SMA-2026-${Math.floor(100 + Math.random() * 900)}`,
          admissionNumber: `ADM-2026-${Math.floor(1000 + Math.random() * 9000)}`,
          userId: newUserId,
          name: regName.trim(),
          email: regEmail.trim().toLowerCase(),
          phone: regPhone.trim() || '+91 98765 43210',
          whatsappPhone: finalWhatsapp,
          whatsappOptIn: regWhatsappOptIn,
          guardianName: 'Self / Guardian',
          guardianPhone: '+91 94460 00000',
          academicBackground: 'Registered Student',
          avatarUrl: newUser.avatarUrl,
          status: 'ACTIVE',
          courseId: regCourseId,
          batchId: 'b-1',
          semesterId: 's-1-1',
          enrollmentDate: new Date().toISOString().split('T')[0],
          skills: ['Enrolled Student'],
          projectsCount: 0,
          certificatesCount: 0,
          attendancePercentage: 100,
          outstandingBalance: 145000,
          careerReadinessScore: 50,
        };
        SwanayaDatabase.set('students', [...studentsList, newStudent]);
      } else if (regRole === 'INSTRUCTOR' || regRole === 'TRAINER') {
        const instructorsList = SwanayaDatabase.get<Instructor[]>('instructors') || [];
        const newInstructor: Instructor = {
          id: `inst-${Date.now()}`,
          userId: newUserId,
          name: regName.trim(),
          email: regEmail.trim().toLowerCase(),
          phone: regPhone.trim() || '+91 98765 43210',
          qualification: 'M.Tech / Lead Specialist',
          specialization: 'Artificial Intelligence & Media Engineering',
          experience: '5+ Years',
          bio: 'Verified Faculty at Swanaya Media Academy.',
          avatarUrl: newUser.avatarUrl,
          status: 'ACTIVE',
          assignedSubjects: ['sub-101', 'sub-102'],
        };
        SwanayaDatabase.set('instructors', [...instructorsList, newInstructor]);
      }

      SwanayaDatabase.log(
        newUser.email,
        newUser.name,
        'USER_REGISTRATION_SERVER',
        `Registered account @${newUser.username} for course ${regCourseId}`
      );

      setLoading(false);
      onLoginSuccess(newUser);
    } catch {
      setVerificationError('Network error completing registration.');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#050918] text-slate-100 flex flex-col selection:bg-blue-500/30 selection:text-blue-200">
      {/* Top Navigation */}
      <div className="border-b border-blue-500/15 bg-[#060b1d]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-blue-300 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Website</span>
          </button>

          <div className="flex items-center gap-3 text-xs text-slate-400">
            <span className="font-serif font-bold tracking-widest text-blue-300">SWANNEXA AI</span>
            <span aria-hidden="true" className="text-slate-700">·</span>
            <span className="hidden sm:inline text-slate-400">Campus Workspace Gateway</span>
          </div>
        </div>
      </div>

      {/* Main Split Showcase & Gateway */}
      <div className="flex-1 flex items-center py-8 lg:py-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          {/* Left Column: Campus & Studio Gallery */}
          <div className="lg:col-span-7 space-y-5">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs font-medium text-blue-300">
                <MapPin className="w-3.5 h-3.5 shrink-0" />
                <span>{academySettings.address || 'Thiruvananthapuram, Kerala'}</span>
              </div>
              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-serif font-bold text-white leading-tight text-balance">
                Inside SWANNEXA AI &amp; Swanaya Academy
              </h1>
              <p className="text-sm text-slate-400 max-w-2xl leading-relaxed">
                Sign in with your verified institution credentials or explore our synthetic demo sandbox across 8 academic and administrative roles.
              </p>
            </div>

            {/* Featured 16:9 Academy Photo */}
            <div className="relative rounded-xl overflow-hidden border border-blue-500/20 bg-[#0b132b] aspect-video shadow-2xl">
              {brokenImages[featuredPhoto.id] ? (
                <div className="w-full h-full bg-gradient-to-br from-[#091128] via-[#0e1a3a] to-[#050918] flex flex-col items-center justify-center p-6 text-center space-y-2">
                  <Camera className="w-8 h-8 text-blue-400" />
                  <p className="text-sm font-serif font-semibold text-white">{featuredPhoto.title}</p>
                  <p className="text-xs text-slate-400">{featuredPhoto.subtitle}</p>
                </div>
              ) : (
                <img
                  src={featuredPhoto.src}
                  alt={featuredPhoto.alt}
                  referrerPolicy="no-referrer"
                  onError={() => setBrokenImages((prev) => ({ ...prev, [featuredPhoto.id]: true }))}
                  className="w-full h-full object-cover"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#050918]/95 via-[#050918]/30 to-transparent pointer-events-none" />
              <div className="absolute bottom-0 inset-x-0 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                <div className="space-y-1">
                  <div className="text-xs text-blue-300 font-medium">{featuredPhoto.location}</div>
                  <h2 className="text-lg sm:text-xl font-serif font-bold text-white">{featuredPhoto.title}</h2>
                  <p className="text-xs text-slate-300 max-w-xl">{featuredPhoto.subtitle}</p>
                </div>
                <span className="text-[11px] font-mono text-slate-400 shrink-0 tabular-nums">
                  {ACADEMY_GALLERY.findIndex((g) => g.id === featuredPhoto.id) + 1} / {ACADEMY_GALLERY.length}
                </span>
              </div>
            </div>

            {/* Secondary 4:3 Campus & Lab Thumbnails */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {secondaryPhotos.map((photo) => (
                <button
                  key={photo.id}
                  type="button"
                  onClick={() => setFeaturedPhotoId(photo.id)}
                  className="group text-left relative rounded-xl overflow-hidden border border-slate-800 hover:border-blue-400/50 bg-[#0b132b] aspect-[4/3] transition-colors cursor-pointer"
                >
                  {brokenImages[photo.id] ? (
                    <div className="w-full h-full bg-gradient-to-br from-[#0b132b] to-[#050918] flex flex-col items-center justify-center p-4 text-center space-y-1.5">
                      <Camera className="w-6 h-6 text-blue-400" />
                      <p className="text-xs font-serif font-semibold text-white">{photo.title}</p>
                    </div>
                  ) : (
                    <img
                      src={photo.src}
                      alt={photo.alt}
                      referrerPolicy="no-referrer"
                      onError={() => setBrokenImages((prev) => ({ ...prev, [photo.id]: true }))}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#050918]/95 via-[#050918]/35 to-transparent pointer-events-none" />
                  <div className="absolute bottom-0 inset-x-0 p-4 space-y-0.5">
                    <p className="text-[11px] font-medium text-blue-300">{photo.location}</p>
                    <p className="text-sm font-serif font-bold text-white group-hover:text-blue-200 transition-colors">
                      {photo.title}
                    </p>
                    <p className="text-xs text-slate-300 line-clamp-1">{photo.subtitle}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Right Column: Login & Registration Gateway */}
          <div className="lg:col-span-5 w-full max-w-md mx-auto lg:max-w-none space-y-5">
            <div className="space-y-3 text-center lg:text-left">
              <div className="space-y-1">
                <h2 className="text-2xl font-serif font-bold text-white tracking-wide">
                  {authMode === 'signin' && 'Sign In to Workspace'}
                  {authMode === 'register' && 'Create Campus Account'}
                  {authMode === 'verify' && 'Email OTP Verification'}
                </h2>
                <p className="text-xs text-slate-400">
                  {authMode === 'signin' && 'Authenticate with your username, email, Google account, or synthetic demo role.'}
                  {authMode === 'register' && 'Register a password-protected Student, Faculty, Trainer, or Staff account.'}
                  {authMode === 'verify' && 'Confirm the 6-digit verification code to finalize registration.'}
                </p>
              </div>

              {authMode !== 'verify' && (
                <div className="flex bg-[#091128] p-1 border border-slate-800 rounded-lg text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('signin');
                      setError('');
                    }}
                    className={`flex-1 py-2 rounded-md transition-all cursor-pointer whitespace-nowrap ${
                      authMode === 'signin'
                        ? 'bg-gradient-to-r from-blue-600 to-violet-600 text-white shadow font-bold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('register');
                      setError('');
                    }}
                    className={`flex-1 py-2 rounded-md transition-all cursor-pointer whitespace-nowrap ${
                      authMode === 'register'
                        ? 'bg-gradient-to-r from-blue-600 to-violet-600 text-white shadow font-bold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Register Account
                  </button>
                </div>
              )}
            </div>

            <div className="glass-card rounded-xl p-6 sm:p-7 shadow-2xl space-y-6">
              {/* MODE 1: SIGN IN */}
              {authMode === 'signin' && (
                <div className="space-y-5">
                  <button
                    type="button"
                    onClick={handleGoogleLogin}
                    disabled={loading}
                    className="w-full py-2.5 bg-[#f8fafc] hover:bg-white text-slate-900 font-bold uppercase text-xs tracking-wider rounded-lg transition-all cursor-pointer shadow-md flex items-center justify-center gap-3 border border-slate-200"
                  >
                    <img
                      src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg"
                      alt="Google"
                      referrerPolicy="no-referrer"
                      className="w-5 h-5"
                    />
                    {loading ? 'Processing...' : 'Continue with Google'}
                  </button>

                  <div className="relative flex items-center py-1">
                    <div className="flex-grow border-t border-slate-800" />
                    <span className="flex-shrink mx-4 text-[10px] text-slate-500 uppercase font-bold tracking-widest font-mono">
                      Username &amp; Password
                    </span>
                    <div className="flex-grow border-t border-slate-800" />
                  </div>

                  <form onSubmit={handleLogin} className="space-y-4">
                    {error && (
                      <div className="flex items-center gap-2 text-xs text-rose-300 font-semibold bg-rose-500/10 border border-rose-500/25 p-3 rounded-lg">
                        <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                        <span>{error}</span>
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <label className="text-[10px] text-slate-400 uppercase font-bold tracking-wider flex items-center gap-1">
                        <UserIcon className="w-3 h-3 text-blue-400 inline" />
                        Username or Email *
                      </label>
                      <div className="relative">
                        <UserIcon className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                        <input
                          type="text"
                          required
                          value={loginInput}
                          onChange={(e) => setLoginInput(e.target.value)}
                          placeholder="e.g. demo.principal or your username"
                          className="w-full bg-[#050918] border border-slate-700 rounded-lg pl-9 pr-4 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-blue-400 font-mono"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">
                        Password *
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                        <input
                          type={showLoginPassword ? 'text' : 'password'}
                          required
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Enter your password"
                          className="w-full bg-[#050918] border border-slate-700 rounded-lg pl-9 pr-10 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-blue-400 font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => setShowLoginPassword(!showLoginPassword)}
                          className="absolute right-3 top-2.5 text-slate-500 hover:text-blue-400 transition-colors cursor-pointer p-0.5"
                          title={showLoginPassword ? 'Hide Password' : 'Show Password'}
                        >
                          {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full py-2.5 bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white font-bold uppercase text-xs tracking-wider rounded-lg transition-all cursor-pointer shadow-lg shadow-blue-900/30 flex items-center justify-center gap-1.5"
                    >
                      {loading ? 'Signing In...' : (
                        <>
                          Sign In to Portal <ArrowRight className="w-3.5 h-3.5" />
                        </>
                      )}
                    </button>
                  </form>

                  {/* Synthetic Demo Sandbox Section */}
                  <div className="pt-4 border-t border-slate-800 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-mono uppercase tracking-wider text-violet-300 font-bold flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-violet-400" />
                        Synthetic Demo Environment
                      </span>
                      <span className="text-[10px] text-slate-400 font-mono">Isolated Sandbox</span>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-normal">
                      Launch any institutional persona using isolated synthetic records without altering live data:
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                      {DEMO_ROLE_BUTTONS.map((btn) => (
                        <button
                          key={btn.role}
                          type="button"
                          disabled={loading}
                          onClick={() => handleDemoSandboxLogin(btn.role)}
                          className="px-2 py-1.5 bg-[#091128] hover:bg-blue-500/20 border border-blue-500/25 rounded text-[11px] font-semibold text-blue-200 transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {btn.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-800">
                    <a
                      href={`https://wa.me/${cleanAdminPhone}?text=${encodeURIComponent(
                        'Hello Admin! I need assistance with logging in or portal access.'
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 w-full py-2 bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-500/35 text-emerald-300 rounded-lg text-xs font-bold font-mono transition-colors"
                    >
                      <MessageCircle className="w-3.5 h-3.5 text-emerald-400" />
                      <span>WhatsApp Admin Support ({adminWhatsAppPhone})</span>
                      <ExternalLink className="w-3 h-3 text-emerald-400" />
                    </a>
                  </div>
                </div>
              )}

              {/* MODE 2: REGISTER */}
              {authMode === 'register' && (
                <form onSubmit={handleRegisterSubmit} className="space-y-4">
                  {error && (
                    <div className="flex items-center gap-2 text-xs text-rose-300 font-semibold bg-rose-500/10 border border-rose-500/25 p-3 rounded-lg">
                      <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                      <span>{error}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">Full Name *</label>
                      <div className="relative">
                        <UserIcon className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
                        <input
                          type="text"
                          required
                          value={regName}
                          onChange={(e) => setRegName(e.target.value)}
                          placeholder="e.g. Ananya Menon"
                          className="w-full bg-[#050918] border border-slate-700 rounded-lg pl-8 pr-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-blue-400"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">Username *</label>
                      <div className="relative">
                        <UserPlus className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
                        <input
                          type="text"
                          required
                          value={regUsername}
                          onChange={(e) => setRegUsername(e.target.value)}
                          placeholder="e.g. ananya.m"
                          className="w-full bg-[#050918] border border-slate-700 rounded-lg pl-8 pr-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-blue-400 font-mono"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">Email Address *</label>
                    <div className="relative">
                      <Mail className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
                      <input
                        type="email"
                        required
                        value={regEmail}
                        onChange={(e) => setRegEmail(e.target.value)}
                        placeholder="student@campus.edu.in"
                        className="w-full bg-[#050918] border border-slate-700 rounded-lg pl-8 pr-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-blue-400 font-mono"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">Phone Number</label>
                      <div className="relative">
                        <Phone className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
                        <input
                          type="tel"
                          value={regPhone}
                          onChange={(e) => {
                            setRegPhone(e.target.value);
                            if (!regWhatsappPhone) setRegWhatsappPhone(e.target.value);
                          }}
                          placeholder="+91 9876543210"
                          className="w-full bg-[#050918] border border-slate-700 rounded-lg pl-8 pr-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-blue-400 font-mono"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">Account Role *</label>
                      <select
                        value={regRole}
                        onChange={(e) => setRegRole(e.target.value as UserRole)}
                        className="w-full bg-[#050918] border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-blue-400 font-semibold cursor-pointer"
                      >
                        <option value="STUDENT">Student</option>
                        <option value="INSTRUCTOR">Faculty / Instructor</option>
                        <option value="TRAINER">Industry Trainer</option>
                        <option value="COUNSELLOR">Counsellor</option>
                        <option value="PARENT">Parent / Guardian</option>
                        <option value="REVIEWER">Academic Reviewer</option>
                        <option value="ALUMNI">Alumni Graduate</option>
                        <option value="FINANCE">Finance Officer</option>
                        <option value="CAREER">Career Specialist</option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-2.5 bg-[#091128]/70 p-3.5 border border-slate-800 rounded-lg">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[10px] text-blue-300 uppercase font-bold tracking-wider flex items-center gap-1.5">
                        <BookOpen className="w-3.5 h-3.5 text-blue-400" />
                        Preferred Program *
                      </label>
                      {onOpenCourseSelection && (
                        <button
                          type="button"
                          onClick={() => onOpenCourseSelection(regCourseId)}
                          className="text-[10px] font-semibold text-blue-300 hover:text-white underline underline-offset-2 cursor-pointer whitespace-nowrap"
                        >
                          Browse Course Catalog →
                        </button>
                      )}
                    </div>

                    {coursesList.length === 0 ? (
                      <p className="text-[11px] text-slate-400">Default institutional curriculum will be assigned.</p>
                    ) : (
                      <select
                        value={regCourseId}
                        onChange={(e) => setRegCourseId(e.target.value)}
                        className="w-full bg-[#050918] border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-blue-400 font-semibold cursor-pointer"
                      >
                        {coursesList.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.code ? `${c.code}: ` : ''}
                            {c.name} ({c.duration || 'Flexible'})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  <div className="space-y-2 bg-emerald-950/20 p-3 border border-emerald-500/25 rounded-lg">
                    <label className="text-[10px] text-emerald-300 uppercase font-bold tracking-wider flex items-center gap-1.5">
                      <MessageCircle className="w-3.5 h-3.5 text-emerald-400" />
                      WhatsApp Alerts Number
                    </label>
                    <input
                      type="tel"
                      value={regWhatsappPhone}
                      onChange={(e) => setRegWhatsappPhone(e.target.value)}
                      placeholder={`WhatsApp Number (e.g. ${adminWhatsAppPhone})`}
                      className="w-full bg-[#050918] border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-emerald-400 font-mono"
                    />
                    <label className="flex items-start gap-2 cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={regWhatsappOptIn}
                        onChange={(e) => setRegWhatsappOptIn(e.target.checked)}
                        className="mt-0.5 rounded border-slate-700 text-emerald-500 cursor-pointer"
                      />
                      <span className="text-[11px] text-slate-300 leading-normal">
                        Receive class timetables, assignment reminders, and exam notifications.
                      </span>
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">
                        Password (6+ chars) *
                      </label>
                      <div className="relative">
                        <Lock className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
                        <input
                          type={showRegPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          value={regPassword}
                          onChange={(e) => setRegPassword(e.target.value)}
                          placeholder="••••••••"
                          className="w-full bg-[#050918] border border-slate-700 rounded-lg pl-8 pr-8 py-2 text-xs text-slate-100 focus:outline-none focus:border-blue-400 font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => setShowRegPassword(!showRegPassword)}
                          className="absolute right-2 top-2 text-slate-500 hover:text-blue-400 transition-colors cursor-pointer p-0.5"
                        >
                          {showRegPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">
                        Confirm Password *
                      </label>
                      <div className="relative">
                        <Lock className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
                        <input
                          type={showRegConfirmPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          value={regConfirmPassword}
                          onChange={(e) => setRegConfirmPassword(e.target.value)}
                          placeholder="••••••••"
                          className="w-full bg-[#050918] border border-slate-700 rounded-lg pl-8 pr-8 py-2 text-xs text-slate-100 focus:outline-none focus:border-blue-400 font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => setShowRegConfirmPassword(!showRegConfirmPassword)}
                          className="absolute right-2 top-2 text-slate-500 hover:text-blue-400 transition-colors cursor-pointer p-0.5"
                        >
                          {showRegConfirmPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-2.5 mt-2 bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white font-bold uppercase text-xs tracking-wider rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    {loading ? 'Verifying...' : 'Continue to Email Verification'} <ArrowRight className="w-3.5 h-3.5" />
                  </button>

                  <div className="text-center pt-2">
                    <p className="text-xs text-slate-400">
                      Already registered?{' '}
                      <button
                        type="button"
                        onClick={() => {
                          setAuthMode('signin');
                          setError('');
                        }}
                        className="text-blue-300 font-semibold hover:underline cursor-pointer"
                      >
                        Sign In
                      </button>
                    </p>
                  </div>
                </form>
              )}

              {/* MODE 3: EMAIL OTP VERIFICATION */}
              {authMode === 'verify' && (
                <form onSubmit={handleVerifyOtp} className="space-y-5">
                  <div className="bg-blue-500/10 border border-blue-500/30 rounded-lg p-4 space-y-2">
                    <div className="flex items-center gap-2 text-blue-300 text-xs font-bold">
                      <Mail className="w-4 h-4 shrink-0" />
                      <span>Verification Confirmation for {regEmail}</span>
                    </div>
                    <p className="text-[11px] text-slate-300">
                      Enter the 6-digit verification code below to create your hashed account and sign in:
                    </p>
                    <div className="bg-[#050918] border border-blue-500/35 rounded p-2.5 flex items-center justify-between">
                      <span className="text-[10px] text-slate-400 uppercase tracking-widest font-mono">
                        Simulated OTP Code:
                      </span>
                      <span className="text-base font-mono font-bold text-blue-300 tracking-widest bg-blue-500/15 px-2.5 py-0.5 rounded border border-blue-500/30">
                        {generatedOtp}
                      </span>
                    </div>
                  </div>

                  {resendNotification && (
                    <div className="text-[11px] text-emerald-300 font-medium flex items-center gap-1.5 bg-emerald-500/10 border border-emerald-500/20 p-2 rounded">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                      <span>New verification code generated.</span>
                    </div>
                  )}

                  {verificationError && (
                    <div className="flex items-center gap-2 text-xs text-rose-300 font-semibold bg-rose-500/10 border border-rose-500/25 p-3 rounded-lg">
                      <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                      <span>{verificationError}</span>
                    </div>
                  )}

                  <div className="space-y-2">
                    <label className="text-[10px] text-slate-400 uppercase font-bold tracking-wider flex items-center justify-between">
                      <span>Enter 6-Digit OTP Code *</span>
                      <button
                        type="button"
                        onClick={handleResendOtp}
                        className="text-blue-300 hover:underline flex items-center gap-1 text-[10px] cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" /> Resend Code
                      </button>
                    </label>
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                      <input
                        type="text"
                        required
                        maxLength={6}
                        value={enteredOtp}
                        onChange={(e) => setEnteredOtp(e.target.value.replace(/\D/g, ''))}
                        placeholder="000000"
                        className="w-full bg-[#050918] border border-slate-700 rounded-lg pl-9 pr-4 py-2.5 text-center text-lg font-mono tracking-[0.5em] text-blue-300 focus:outline-none focus:border-blue-400 font-bold"
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setAuthMode('register')}
                      className="px-4 py-2.5 bg-[#091128] hover:bg-slate-800 border border-slate-700 text-slate-300 text-xs font-semibold rounded-lg cursor-pointer transition-colors"
                    >
                      Back
                    </button>

                    <button
                      type="submit"
                      disabled={loading || enteredOtp.length !== 6}
                      className="flex-1 py-2.5 bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 disabled:opacity-50 text-white font-bold uppercase text-xs tracking-wider rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      {loading ? 'Creating Account...' : (
                        <>
                          Verify &amp; Create Account <CheckCircle2 className="w-3.5 h-3.5" />
                        </>
                      )}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
