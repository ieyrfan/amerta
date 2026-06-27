document.addEventListener('DOMContentLoaded', () => {
    // Elements
    const step1 = document.getElementById('step-1');
    const step2 = document.getElementById('step-2');
    const btnRequest = document.getElementById('btn-request-otp');
    const btnVerify = document.getElementById('btn-verify-otp');
    const btnBack = document.getElementById('btn-back');
    const error1 = document.getElementById('error-message-1');
    const error2 = document.getElementById('error-message-2');
    const btnSignup = document.getElementById('btn-signup');

    // State
    let currentOperatorEmail = '';
    let isSignupMode = false;

    // Helper to call Cognito Identity Provider API
    async function callCognito(target, payload) {
        const response = await fetch(`https://cognito-idp.${CONFIG.COGNITO_REGION}.amazonaws.com/`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/x-amz-json-1.1',
                'X-Amz-Target': `AWSCognitoIdentityProviderService.${target}`
            },
            body: JSON.stringify(payload)
        });
        const data = await response.json();
        if (!response.ok) {
            throw new Error(data.message || data.Message || 'Authentication failed');
        }
        return data;
    }

    // Toggle Sign Up Mode
    btnSignup.addEventListener('click', (e) => {
        e.preventDefault();
        isSignupMode = !isSignupMode;
        if (isSignupMode) {
            btnRequest.textContent = 'Register New Operator';
            btnSignup.textContent = '← Back to Login';
        } else {
            btnRequest.textContent = 'Secure Login';
            btnSignup.textContent = 'Register New Operator';
        }
        error1.textContent = '';
    });

    // Step 1: Login or Sign Up
    step1.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const email = document.getElementById('operator-id').value.trim();
        const password = document.getElementById('operator-password').value;
        currentOperatorEmail = email;
        
        error1.textContent = '';
        btnRequest.disabled = true;
        btnRequest.textContent = 'Processing...';

        try {
            if (isSignupMode) {
                // Sign Up Flow
                await callCognito('SignUp', {
                    ClientId: CONFIG.COGNITO_CLIENT_ID,
                    Username: email,
                    Password: password,
                    UserAttributes: [
                        { Name: 'email', Value: email }
                    ]
                });
                
                // Show Step 2 to enter Verification Code sent to email
                step1.classList.remove('active');
                step2.classList.add('active');
                
            } else {
                // Sign In Flow
                const authData = await callCognito('InitiateAuth', {
                    AuthFlow: 'USER_PASSWORD_AUTH',
                    ClientId: CONFIG.COGNITO_CLIENT_ID,
                    AuthParameters: {
                        USERNAME: email,
                        PASSWORD: password
                    }
                });
                
                // Save JWT Tokens
                sessionStorage.setItem('amerta_id_token', authData.AuthenticationResult.IdToken);
                sessionStorage.setItem('amerta_access_token', authData.AuthenticationResult.AccessToken);
                sessionStorage.setItem('amerta_operator_id', email.split('@')[0]);
                sessionStorage.setItem('amerta_auth_time', Date.now());
                
                window.location.href = 'index.html';
            }
        } catch (err) {
            error1.textContent = err.message;
        } finally {
            btnRequest.disabled = false;
            btnRequest.textContent = isSignupMode ? 'Register New Operator' : 'Secure Login';
        }
    });

    // Step 2: Verify Registration OTP (Only used for Sign Up)
    step2.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const enteredCode = document.getElementById('otp-code').value.trim();
        error2.textContent = '';
        btnVerify.disabled = true;
        btnVerify.textContent = 'Verifying...';

        try {
            await callCognito('ConfirmSignUp', {
                ClientId: CONFIG.COGNITO_CLIENT_ID,
                Username: currentOperatorEmail,
                ConfirmationCode: enteredCode
            });
            
            // Registration complete, go back to login
            alert('Registration complete! Please log in.');
            step2.classList.remove('active');
            step1.classList.add('active');
            isSignupMode = false;
            btnRequest.textContent = 'Secure Login';
            btnSignup.textContent = 'Register New Operator';
            document.getElementById('operator-password').value = '';
            
        } catch (err) {
            error2.textContent = err.message;
        } finally {
            btnVerify.disabled = false;
            btnVerify.textContent = 'Confirm Registration';
        }
    });

    // Back Button: Return to Step 1
    btnBack.addEventListener('click', (e) => {
        e.preventDefault();
        step2.classList.remove('active');
        step1.classList.add('active');
        document.getElementById('otp-code').value = '';
        error2.textContent = '';
    });
});
