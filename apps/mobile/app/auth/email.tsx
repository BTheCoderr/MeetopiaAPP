import { useState } from 'react'
import { Pressable, StyleSheet, Text, TextInput } from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import Screen from '@/components/ui/Screen'
import Brandmark from '@/components/ui/Brandmark'
import { api } from '@/lib/api'
import { accountStatus } from '@/lib/auth'
import { colors, displayFamily, radius } from '@/theme/theme'

export default function EmailAuthScreen() {
  const router = useRouter()
  const params = useLocalSearchParams<{ mode?: string }>()
  const purpose = params.mode === 'verify' ? 'verify' : 'signin'
  const [email,setEmail] = useState('')
  const [code,setCode] = useState('')
  const [message,setMessage] = useState('')
  const [error,setError] = useState('')
  const [busy,setBusy] = useState(false)
  async function submit(action: 'request'|'redeem') {
    if (busy) return
    setBusy(true);setError('');setMessage('')
    try {
      const result = await api<{ message?: string; verified?: boolean }>('/api/auth/email/'+action,{method:'POST',body:JSON.stringify({purpose,email,...(action==='redeem'?{code}:{})})})
      if (action==='redeem'||result.verified) {
        const {adultConfirmed}=await accountStatus()
        router.replace(adultConfirmed?'/':'/onboarding/age-gate')
      } else setMessage(result.message||'Check your email.')
    } catch(cause) {setError(cause instanceof Error?cause.message:'Could not continue.')}
    finally {setBusy(false)}
  }
  return <Screen center scroll><Brandmark size={72}/><Text style={styles.title}>{purpose==='verify'?'Verify your email':'Sign in by email'}</Text>
    <Text style={styles.subtitle}>{purpose==='verify'?'Enter the code sent to your signed-in account.':'Use your previously verified Meetopia email. First-time verification requires password sign-in.'}</Text>
    {purpose==='signin'&&<TextInput style={styles.input} placeholder="Email address" placeholderTextColor={colors.textMuted} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" accessibilityLabel="Email address"/>}
    <Pressable style={styles.button} disabled={busy||(purpose==='signin'&&!email.includes('@'))} onPress={()=>void submit('request')}><Text style={styles.buttonText}>Send email code</Text></Pressable>
    <TextInput style={styles.input} placeholder="Six-digit code" placeholderTextColor={colors.textMuted} value={code} onChangeText={v=>setCode(v.replace(/\D/g,'').slice(0,6))} keyboardType="number-pad" textContentType="oneTimeCode" accessibilityLabel="Six-digit code" maxLength={6}/>
    <Pressable style={styles.button} disabled={busy||code.length!==6||(purpose==='signin'&&!email.includes('@'))} onPress={()=>void submit('redeem')}><Text style={styles.buttonText}>Confirm code</Text></Pressable>
    {message?<Text style={styles.subtitle} accessibilityLiveRegion="polite">{message}</Text>:null}{error?<Text style={styles.error} accessibilityRole="alert">{error}</Text>:null}
    <Pressable style={styles.link} onPress={()=>router.replace('/auth/signin')}><Text style={styles.buttonText}>Use password instead</Text></Pressable>
    {purpose==='verify'&&<Pressable style={styles.link} onPress={async()=>{try{const {adultConfirmed}=await accountStatus();router.replace(adultConfirmed?'/':'/onboarding/age-gate')}catch{router.replace('/auth/signin')}}}><Text style={styles.buttonText}>Continue for now</Text></Pressable>}
  </Screen>
}
const styles=StyleSheet.create({
 title:{fontFamily:displayFamily,fontSize:34,fontWeight:'600',color:colors.textPrimary,textAlign:'center',marginVertical:18},
 subtitle:{color:colors.textSecondary,textAlign:'center',marginBottom:16,lineHeight:21},
 input:{minHeight:48,backgroundColor:colors.surface,borderColor:colors.border,borderWidth:1,borderRadius:radius.md,paddingHorizontal:14,color:colors.textPrimary,marginVertical:8},
 button:{minHeight:48,borderRadius:radius.md,backgroundColor:colors.brandPurple,alignItems:'center',justifyContent:'center',marginVertical:8},
 buttonText:{color:colors.textPrimary,fontWeight:'600',fontSize:15},link:{padding:14,alignItems:'center'},error:{color:colors.danger,marginVertical:8}
})
